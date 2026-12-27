"""
Shopify Scraper Module for NutriDeals
Generic scraper for Shopify stores with strict blacklist, whey whitelist,
stock availability, compare_at_price (real promo) extraction, and French store localization.
"""

import time
import requests
from typing import Dict, List, Optional
from .base_scraper import BaseScraper, ScrapedProduct, ProductVariant

try:
    from core.protein_scorer import extract_or_estimate_protein_metrics
except ImportError:
    from backend.core.protein_scorer import extract_or_estimate_protein_metrics


SHOPIFY_BRANDS = [
    {"name": "Nutrimuscle", "url": "https://www.nutrimuscle.com", "product_url_prefix": "https://www.nutrimuscle.com/products/"},
    {"name": "ESN", "url": "https://www.esn.com", "product_url_prefix": "https://www.esn.com/products/"},
    {"name": "Inshape Nutrition", "url": "https://www.inshape-nutrition.com", "product_url_prefix": "https://www.inshape-nutrition.com/products/"},
    {"name": "Nutrimea", "url": "https://www.nutrimea.com", "product_url_prefix": "https://www.nutrimea.com/fr-fr/products/"},
    {"name": "BioTech USA", "url": "https://shop.biotechusa.fr", "product_url_prefix": "https://shop.biotechusa.fr/products/"},
]

# Obsolete / discontinued product handles that redirect away from active product pages
OBSOLETE_HANDLES = {
    "proteine-clear-whey-nutrimea-sport",
    "whey-it"
}


class ShopifyScraper(BaseScraper):
    """
    Generic Scraper for Shopify stores with strict filtering, French store localization, and browser session handling.
    """

    def __init__(self, brand_name: str, base_url: str, product_url_prefix: Optional[str] = None):
        super().__init__(brand_name=brand_name, base_url=base_url)
        self.product_url_prefix = product_url_prefix or f"{self.base_url}/products/"
        self.session = requests.Session()

    def fetch_data(self) -> List[dict]:
        """
        Fetch all products from Shopify endpoint using pagination and session headers.
        Raises when a page cannot be read: a failure must not look like the end of the catalogue.
        """
        all_products = []
        page = 1
        
        session = self.session
        session.headers.update({
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
            "Cache-Control": "no-cache",
            "Pragma": "no-cache"
        })

        while True:
            url = f"{self.base_url}/products.json?limit=50&page={page}"
            products = None
            error = None
            
            for attempt in range(4):
                try:
                    response = session.get(url, timeout=15)
                    if response.status_code == 200:
                        data = response.json()
                        products = data.get("products", [])
                        break
                    error = f"HTTP {response.status_code}"
                    if response.status_code == 429:
                        wait_sec = 2.0 * (attempt + 1)
                        print(f"[{self.brand_name}] Rate limit 429 touché. Attente de {wait_sec:.1f}s (essai {attempt+1}/4)...")
                        time.sleep(wait_sec)
                    else:
                        break
                except Exception as e:
                    error = e
                    time.sleep(1.0)

            if products is None:
                raise RuntimeError(f"{url} illisible ({error})")

            if not products:
                break

            all_products.extend(products)
            if len(products) < 50:
                break

            page += 1
            time.sleep(0.5)

        return all_products

    def fetch_net_weights(self, handle: str) -> Dict[str, float]:
        """
        Reads the net weight behind the shop's official unit price, by variant id.
        products.json does not carry it, the product's own .js page does.
        """
        time.sleep(0.5)
        try:
            response = self.session.get(f"{self.base_url}/products/{handle}.js", timeout=15)
            response.raise_for_status()
            variants = response.json().get("variants", [])
        except (requests.RequestException, ValueError) as e:
            print(f"[{self.brand_name}] Poids net indisponible pour {handle} : {e}")
            return {}

        weights = {}
        for var in variants:
            measure = var.get("unit_price_measurement") or {}
            weight = self.parse_weight_in_kg(f"{measure.get('quantity_value')} {measure.get('quantity_unit')}")
            if weight:
                weights[str(var.get("id"))] = weight
        return weights

    def parse_products(self, raw_items: List[dict]) -> List[ScrapedProduct]:
        """
        Parses Shopify raw products array into ScrapedProduct objects,
        extracting prices, compare_at_price (real promos), stock status, and weight.
        """
        parsed_products = []

        for item in raw_items:
            title = item.get("title", "").strip()
            handle = item.get("handle", "")
            tags = [str(t) for t in item.get("tags", [])]
            body_html = item.get("body_html", "") or ""

            # Filter out obsolete/discontinued product handles
            if handle in OBSOLETE_HANDLES:
                continue

            # Apply strict Whey validation & Blacklist
            if not self.is_valid_whey_product(title, product_type=item.get("product_type") or "", tags=tags):
                continue

            # Generate French localized product URL
            product_url = f"{self.product_url_prefix}{handle}" if handle else self.base_url
            
            # Extract image
            images = item.get("images", [])
            image_url = images[0].get("src") if images else None

            category = "whey"

            raw_variants = item.get("variants", [])
            variants: List[ProductVariant] = []
            net_weights: Optional[Dict[str, float]] = None  # fetched only when titles give no weight

            for var in raw_variants:
                var_id = str(var.get("id"))
                var_title = var.get("title", "Default").strip()
                
                if self.LIQUID_PATTERN.search(var_title):
                    continue

                # Extract Price
                try:
                    price = float(var.get("price", 0.0))
                except (ValueError, TypeError):
                    price = 0.0

                # Extract Compare At Price (Real Promo)
                compare_at_price = None
                raw_compare = var.get("compare_at_price")
                if raw_compare:
                    try:
                        parsed_cap = float(raw_compare)
                        if parsed_cap > price:
                            compare_at_price = parsed_cap
                    except (ValueError, TypeError):
                        pass

                # Net weight in KG. Never use "grams": it is the shipping weight, packaging included.
                weight_kg = self.parse_weight_in_kg(var_title) or self.parse_weight_in_kg(title)
                if not weight_kg:
                    if net_weights is None:
                        net_weights = self.fetch_net_weights(handle)
                    weight_kg = net_weights.get(var_id)

                # Filter out small samples or 0-weight items (require weight >= 0.35kg if weight is parsed)
                if weight_kg and weight_kg < self.MIN_WEIGHT_KG:
                    continue

                price_per_kg = self.calculate_price_per_kg(price, weight_kg)
                sku = var.get("sku")
                available = bool(var.get("available", True))
                var_url = f"{product_url}?variant={var_id}" if var_id else product_url

                variants.append(
                    ProductVariant(
                        id=var_id,
                        title=var_title,
                        flavor=var_title if var_title != "Default Title" else None,
                        price=price,
                        compare_at_price=compare_at_price,
                        weight_kg=weight_kg,
                        price_per_kg=price_per_kg,
                        sku=sku,
                        available=available,
                        url=var_url,
                    )
                )

            if variants:
                # Extract & calculate Protein Score metrics
                protein_metrics = extract_or_estimate_protein_metrics(
                    title=title,
                    description=body_html,
                    brand=self.brand_name
                )

                parsed_products.append(
                    ScrapedProduct(
                        brand=self.brand_name,
                        title=title,
                        url=product_url,
                        image_url=image_url,
                        category=category,
                        variants=variants,
                        protein_percentage=protein_metrics["protein_percentage"],
                        has_aminogram=protein_metrics["has_aminogram"],
                        leucine_per_100g=protein_metrics["leucine_per_100g"],
                        protein_score=protein_metrics["protein_score"],
                    )
                )

        return parsed_products
