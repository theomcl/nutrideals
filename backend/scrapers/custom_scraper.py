"""
Prozis scraper for NutriDeals.
prozis.com turns robots away, so this reads what Prozis itself publishes on Google Shopping:
price, stock and link of its own offers in France, through Firecrawl's shopping service.
"""

import os
import re
import requests
from typing import List, Optional
from .base_scraper import BaseScraper, ScrapedProduct, ProductVariant

try:
    from core.protein_scorer import extract_or_estimate_protein_metrics
except ImportError:
    from backend.core.protein_scorer import extract_or_estimate_protein_metrics


class ProzisScraper(BaseScraper):
    """
    Costs about 90 Firecrawl credits per run (5 per search, 5 per product).
    """

    API_URL = "https://api.firecrawl.dev/v2/scrape"
    STORE = "prozis.com"
    QUERIES = ["Prozis whey protéine", "Prozis whey 900g"]

    # Cheaper offers are single-dose sachets, not worth the 5 credits
    MIN_PRICE = 10

    # Monday and Thursday: a daily run would exceed the 1,000 free credits of the month
    DAYS = (0, 3)

    def __init__(self):
        super().__init__(brand_name="Prozis", base_url="https://www.prozis.com/fr/fr")
        self.api_key = os.getenv("FIRECRAWL_API_KEY")

    def call(self, capability: str, **options) -> dict:
        response = requests.post(
            self.API_URL,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={"alexandria": {"provider": "firecrawl-shopping", "capability": capability, "options": options}},
            timeout=90,
        )
        if response.status_code != 200:
            raise RuntimeError(f"Firecrawl {capability} : HTTP {response.status_code} {response.text[:200]}")
        result = response.json()["data"]["alexandria"][0]
        if result.get("error"):
            raise RuntimeError(f"Firecrawl {capability} : {result['error']}")
        return result["data"]

    def fetch_data(self) -> List[dict]:
        """Every offer made by prozis.com itself on the wheys found."""
        tokens = {}
        for query in self.QUERIES:
            for result in self.call("products/search", query=query, country="fr", language="fr")["shopping_results"]:
                sold_by_prozis = result["source"] == self.STORE or (
                    result.get("multiple_sources") and "prozis" in result["title"].lower()
                )
                if sold_by_prozis and result["extracted_price"] >= self.MIN_PRICE and self.is_valid_whey_product(result["title"]):
                    # Formats of one whey share the product id, not the price
                    tokens.setdefault((result["product_id"], result["extracted_price"]), result["product_token"])

        offers = {}
        for token in tokens.values():
            product = self.call("products/offers", product_token=token).get("product") or {}
            for store in product.get("stores", []):
                if store["name"] == self.STORE and store.get("link"):
                    offers[store["link"]] = {**store, "image": next(iter(product.get("thumbnails", [])), None)}
        if not offers:
            raise RuntimeError("Aucune offre Prozis sur Google Shopping")
        return list(offers.values())

    @staticmethod
    def parse_price(text: Optional[str]) -> Optional[float]:
        """'1 039,99 €' gives 1039.99."""
        digits = re.sub(r"[^\d,]", "", text or "").replace(",", ".")
        return float(digits) if digits else None

    def parse_products(self, raw_items: List[dict]) -> List[ScrapedProduct]:
        products = []
        for offer in raw_items:
            weight_kg = self.parse_weight_in_kg(offer["title"])
            # Without a weight, a 30 g sachet cannot be told from a tub
            if not weight_kg or weight_kg < self.MIN_WEIGHT_KG or not self.is_valid_whey_product(offer["title"]):
                continue

            # "Zero Diet Whey 750 g" becomes "Zero Diet Whey - 750 g", the form the site groups formats by
            title = re.sub(r"\s*-?\s*(\d+(?:[.,]\d+)?\s*k?g)$", r" - \1", offer["title"].strip(), flags=re.IGNORECASE)
            price = offer["extracted_price"]
            old_price = self.parse_price(offer.get("original_price"))
            details = " ".join(offer.get("details_and_offers", [])).lower()

            protein_metrics = extract_or_estimate_protein_metrics(title=title, brand=self.brand_name)
            products.append(ScrapedProduct(
                brand=self.brand_name,
                title=title,
                url=offer["link"],
                image_url=offer["image"],
                variants=[ProductVariant(
                    title=title,
                    price=price,
                    compare_at_price=old_price if old_price and old_price > price else None,
                    weight_kg=weight_kg,
                    price_per_kg=self.calculate_price_per_kg(price, weight_kg),
                    available="non disponible" not in details and "rupture" not in details,
                    url=offer["link"],
                )],
                protein_percentage=protein_metrics["protein_percentage"],
                has_aminogram=protein_metrics["has_aminogram"],
                leucine_per_100g=protein_metrics["leucine_per_100g"],
                protein_score=protein_metrics["protein_score"],
            ))
        return products
