"""
Shopify scrapers for NutriDeals.
ShopifyScraper reads the shop's sitemap, then the public file of each whey.
UcpScraper asks the catalogue service that Shopify shops open to programs (/agents.md).
"""

import html
import re
import time
import requests
from typing import List
from .base_scraper import BaseScraper, ScrapedProduct, ProductVariant

try:
    from core.quality_scorer import rate, read_open_food_facts, read_page
except ImportError:
    from backend.core.quality_scorer import rate, read_open_food_facts, read_page


USER_AGENT = "NutriDeals/1.0 (price comparison)"

SHOPIFY_BRANDS = [
    {"name": "Nutrimuscle", "url": "https://www.nutrimuscle.com", "ucp": True},
    {"name": "ESN", "url": "https://www.esn.com"},
    {"name": "Inshape Nutrition", "url": "https://www.inshape-nutrition.com"},
    {"name": "Nutrimea", "url": "https://www.nutrimea.com"},
    {"name": "BioTech USA", "url": "https://shop.biotechusa.fr"},
]


class ShopifyScraper(BaseScraper):
    """
    Collects a shop from its sitemap. Not from /products.json, which leaves products out
    without saying so (it never listed ESN's Designer Whey).
    """

    # Which product pages of the sitemap are worth opening
    CANDIDATE_PATTERN = re.compile(r'whey|prot|isol|hydroly|lacto', re.IGNORECASE)

    BARCODES_PER_PRODUCT = 15

    def __init__(self, brand_name: str, base_url: str):
        super().__init__(brand_name=brand_name, base_url=base_url)
        self.session = requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT

    def request(self, method: str, url: str, **kwargs) -> requests.Response:
        """One polite request, tried again when the shop is busy. Returns the last response."""
        for attempt in range(4):
            time.sleep(0.5 if attempt == 0 else 5 * attempt)
            try:
                response = self.session.request(method, url, timeout=30, **kwargs)
            except requests.RequestException as e:
                if attempt == 3:
                    raise RuntimeError(f"{url} illisible ({e})")
                continue
            if response.status_code != 429 and response.status_code < 500:
                break
        return response

    def read(self, method: str, url: str, **kwargs) -> requests.Response:
        """Raises when the answer is not a 200: a failure must not look like an empty catalogue."""
        response = self.request(method, url, **kwargs)
        if response.status_code != 200:
            raise RuntimeError(f"{url} illisible (HTTP {response.status_code})")
        return response

    def candidate_handles(self) -> List[str]:
        """Product pages of the sitemap that may be a whey, each once whatever the number of languages."""
        index = self.read("GET", f"{self.base_url}/sitemap.xml").text
        handles = {}
        for sitemap in re.findall(r'<loc>([^<]*sitemap_products[^<]*)</loc>', index):
            for entry in re.findall(r'<url>.*?</url>', self.read("GET", html.unescape(sitemap)).text, re.DOTALL):
                handle = re.search(r'<loc>[^<]*/products/([^<]+)</loc>', entry)
                title = re.search(r'<image:title>([^<]*)', entry)
                name = html.unescape(title[1]) if title else ""
                if handle and self.CANDIDATE_PATTERN.search(f"{handle[1]} {name}") and not self.is_blacklisted(name):
                    handles[handle[1]] = True
        if not handles:
            raise RuntimeError(f"{self.base_url}/sitemap.xml : aucune fiche trouvée")
        return list(handles)

    def fetch_data(self) -> List[dict]:
        """Products in the format of Shopify's /products/<handle>.js (prices in cents)."""
        items = []
        for handle in self.candidate_handles():
            url = f"{self.base_url}/products/{handle}.js"
            # The sitemap also lists pages that only exist in another language
            if (response := self.request("GET", url)).status_code == 404:
                continue
            if response.status_code != 200:
                raise RuntimeError(f"{url} illisible (HTTP {response.status_code})")
            items.append(response.json())
        return items

    def parse_products(self, raw_items: List[dict]) -> List[ScrapedProduct]:
        """
        Keeps the whey powders, with price, compare_at_price (real promos), stock and net weight.
        """
        parsed_products = []

        for item in raw_items:
            title = item["title"].strip()
            if not self.is_valid_whey_product(title, product_type=item.get("type") or "", tags=item.get("tags")):
                continue

            product_url = f"{self.base_url}/products/{item['handle']}"
            variants: List[ProductVariant] = []

            for var in item["variants"]:
                var_title = var["title"].strip()
                if self.LIQUID_PATTERN.search(var_title):
                    continue

                price = var["price"] / 100
                compare_at_price = (var.get("compare_at_price") or 0) / 100

                # Net weight in KG. Never use "weight": it is the shipping weight, packaging included.
                measure = var.get("unit_price_measurement") or {}
                weight_kg = (
                    self.parse_weight_in_kg(var_title)
                    or self.parse_weight_in_kg(title)
                    or self.parse_weight_in_kg(f"{measure.get('quantity_value')} {measure.get('quantity_unit')}")
                )
                if weight_kg and weight_kg < self.MIN_WEIGHT_KG:
                    continue

                variants.append(
                    ProductVariant(
                        id=str(var["id"]),
                        title=var_title,
                        flavor=var_title if var_title != "Default Title" else None,
                        price=price,
                        compare_at_price=compare_at_price if compare_at_price > price else None,
                        weight_kg=weight_kg,
                        price_per_kg=self.calculate_price_per_kg(price, weight_kg),
                        sku=var.get("sku"),
                        barcode=var.get("barcode"),
                        available=var["available"],
                        url=f"{product_url}?variant={var['id']}",
                    )
                )

            if variants:
                image_url = item.get("featured_image")
                parsed_products.append(
                    ScrapedProduct(
                        brand=self.brand_name,
                        title=title,
                        url=product_url,
                        image_url=f"https:{image_url}" if image_url and image_url.startswith("//") else image_url,
                        variants=variants,
                    )
                )

        return parsed_products

    def scrape(self) -> List[ScrapedProduct]:
        products = super().scrape()
        self.add_quality(products)
        return products

    def add_quality(self, products: List[ScrapedProduct]):
        """
        Rates each whey from the label on its page, or from Open Food Facts when the page has no
        nutrition table. A failure only leaves the product without a new score: prices come first.
        """
        facts = {}
        for product in products:
            try:
                response = self.request("GET", product.url)
                response.raise_for_status()
                facts[product.url] = read_page(response.text)
            except Exception as e:
                print(f"[{self.brand_name}] {product.title} : étiquette illisible ({e})")

        # The database answers a few anonymous calls only, so ask once for the whole shop
        barcodes = {
            product.url: [v.barcode for v in product.variants if v.barcode][:self.BARCODES_PER_PRODUCT]
            for product in products if product.url in facts and not facts[product.url]["proteins"]
        }
        if wanted := [barcode for codes in barcodes.values() for barcode in codes]:
            try:
                found = read_open_food_facts(wanted, USER_AGENT)
                for url, codes in barcodes.items():
                    flavours = [found[code] for code in codes if code in found]
                    facts[url].update(
                        source="openfoodfacts",
                        proteins=[f["protein"] for f in flavours],
                        sugars=[f["sugars"] for f in flavours if f["sugars"] is not None],
                    )
            except Exception as e:
                print(f"[{self.brand_name}] Open Food Facts illisible ({e})")

        for product in products:
            if product.url in facts:
                product.quality = rate(facts[product.url])
        print(f"[{self.brand_name}] {sum(bool(p.quality) for p in products)} product(s) rated out of {len(products)}.")


class UcpScraper(ShopifyScraper):
    """
    Same products, read from the shop's Universal Commerce Protocol service. Used for Nutrimuscle,
    whose protection turns Python away from the ordinary pages but which opens this one to programs.
    """

    # shortcut: Shopify's example profile, meant for tests. Host our own before the site goes public.
    AGENT_PROFILE = "https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json"

    def call(self, tool: str, **catalog) -> dict:
        response = self.read("POST", f"{self.base_url}/api/ucp/mcp", json={
            "jsonrpc": "2.0", "id": 1, "method": "tools/call",
            "params": {"name": tool, "arguments": {
                "meta": {"ucp-agent": {"profile": self.AGENT_PROFILE}},
                "catalog": {
                    "context": {"address_country": "FR", "currency": "EUR", "language": "fr"},
                    "filters": {"available": False},  # False means "sold-out products too"
                    **catalog,
                },
            }},
        }).json()
        content = response.get("result", {}).get("structuredContent")
        if content is None:
            raise RuntimeError(f"{self.base_url} : réponse UCP inattendue ({str(response)[:200]})")
        return content

    def add_quality(self, products: List[ScrapedProduct]):
        """No score: this service gives neither the label nor the barcodes."""

    def fetch_data(self) -> List[dict]:
        found = self.call("search_catalog", query="whey", pagination={"limit": 100}).get("products", [])
        if not found:
            raise RuntimeError(f"{self.base_url} : aucun produit dans le catalogue UCP")

        items = []
        for product in found:
            if not self.is_valid_whey_product(product["title"], tags=product.get("tags")):
                continue
            # The search returns 10 variants at most, so ask again for each flavour
            option = product["options"][0] if product.get("options") else None
            choices = [[{"name": option["name"], "label": v["label"]}] for v in option["values"]] if option else [[]]
            variants = {}
            for selected in choices:
                detail = self.call("get_product", id=product["id"], selected=selected)["product"]
                variants.update((v["id"], v) for v in detail["variants"])
            items.append(self.to_shopify(product, list(variants.values())))
        return items

    @staticmethod
    def to_shopify(product: dict, variants: List[dict]) -> dict:
        currencies = {v["price"]["currency"] for v in variants}
        if currencies != {"EUR"}:
            raise RuntimeError(f"{product['title']} : prix en {currencies}, euros attendus")
        return {
            "title": product["title"],
            "handle": product["handle"],
            "tags": product.get("tags"),
            "description": product["description"].get("html"),
            "featured_image": next((m["url"] for m in product.get("media", []) if m["type"] == "image"), None),
            "variants": [
                {
                    "id": v["id"].rsplit("/", 1)[-1],
                    "title": v["title"],
                    "price": v["price"]["amount"],
                    "compare_at_price": (v.get("list_price") or {}).get("amount"),
                    "sku": v.get("sku"),
                    "available": v["availability"]["available"],
                }
                for v in variants
            ],
        }
