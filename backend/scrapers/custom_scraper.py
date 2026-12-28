"""
Prozis scraper for NutriDeals.
prozis.com turns Python away, so Firecrawl opens its category pages, which robots.txt allows.
Google Shopping was dropped: it missed most promotions, 11 prices out of 14 were wrong.
"""

import os
import re
import requests
from typing import List, Optional
from urllib.parse import urljoin

from lxml import html as lxml_html

from .base_scraper import BaseScraper, ScrapedProduct, ProductVariant


class ProzisScraper(BaseScraper):
    """
    Costs 1 Firecrawl credit per category, so about 90 a month out of the 1,000 free ones.
    """

    API_URL = "https://api.firecrawl.dev/v2/scrape"
    CATEGORIES = ["proteine-whey", "isolat-de-whey-et-whey-native", "proteine-whey-hydrolysee"]

    # Clearance of tubs close to their best-before date, in one flavour and a few units
    CLEARANCE = re.compile(r"\bopportunity\b", re.IGNORECASE)

    def __init__(self):
        super().__init__(brand_name="Prozis", base_url="https://www.prozis.com/fr/fr")
        self.api_key = os.getenv("FIRECRAWL_API_KEY")

    def read_category(self, category: str) -> str:
        url = f"{self.base_url}/nutrition-sportive/proteine/{category}"
        response = requests.post(
            self.API_URL,
            headers={"Authorization": f"Bearer {self.api_key}"},
            # maxAge 0: never yesterday's prices from Firecrawl's cache
            json={"url": url, "formats": ["rawHtml"], "proxy": "basic", "maxAge": 0},
            timeout=90,
        )
        if response.status_code != 200:
            raise RuntimeError(f"Firecrawl {category} : HTTP {response.status_code} {response.text[:200]}")
        data = response.json()["data"]
        if data["metadata"].get("statusCode") != 200:
            raise RuntimeError(f"{url} illisible (HTTP {data['metadata'].get('statusCode')})")
        return data["rawHtml"]

    def fetch_data(self) -> List[dict]:
        """Every product card of the categories, each once."""
        cards = {}
        for category in self.CATEGORIES:
            page = self.read_category(category)
            found = lxml_html.fromstring(page).xpath('//a[contains(concat(" ", @class, " "), " product-card ")]')
            total = re.search(r'"pagination":\{"total":(\d+)', page)
            # A second page or a new layout must not look like a smaller catalogue
            if not found or not total or len(found) != int(total[1]):
                raise RuntimeError(f"Prozis {category} : {len(found)} produits lus sur {total[1] if total else '?'}")
            for card in found:
                def text(name: str) -> Optional[str]:
                    return next((e.text_content().strip() for e in card.find_class(name)), None)

                url = urljoin(self.base_url, card.get("href"))
                cards[url] = {
                    "title": text("card-name"),
                    "price": text("price"),
                    "old_price": text("crossed"),
                    "available": "indisponible" not in card.text_content().lower(),
                    "image": next(iter(card.xpath(".//img/@src")), None),
                    "url": url,
                }
        return list(cards.values())

    @staticmethod
    def parse_price(text: Optional[str]) -> Optional[float]:
        """'€1,039.99' gives 1039.99."""
        digits = re.sub(r"[^\d.]", "", text or "")
        return float(digits) if digits else None

    @staticmethod
    def site_title(title: str) -> str:
        """
        The form the site groups formats and flavours by: "Zero Diet Whey 750 g" gives
        "Zero Diet Whey - 750 g", "Clear Whey Isolate - Cola 500 g" gives "Clear Whey Isolate - 500 g Cola".
        """
        title = re.sub(r"\s+-\s+(?=ultimate series)", " ", title, flags=re.IGNORECASE)
        title = re.sub(r"^(Clear Whey Isolate) - (.+?) (\d+\s*g)$", r"\1 - \3 \2", title)
        return re.sub(r"\s*-?\s*(\d+(?:[.,]\d+)?\s*k?g)$", r" - \1", title, flags=re.IGNORECASE)

    def parse_products(self, raw_items: List[dict]) -> List[ScrapedProduct]:
        products = []
        for card in raw_items:
            weight_kg = self.parse_weight_in_kg(card["title"])
            # Without a weight, a 30 g sachet cannot be told from a tub
            if not weight_kg or weight_kg < self.MIN_WEIGHT_KG or not self.is_valid_whey_product(card["title"]):
                continue
            if self.CLEARANCE.search(card["title"]):
                continue

            title = self.site_title(card["title"])
            price = self.parse_price(card["price"])
            if not price:
                raise RuntimeError(f"{card['url']} : prix illisible ({card['price']!r})")
            old_price = self.parse_price(card["old_price"])

            products.append(ScrapedProduct(
                brand=self.brand_name,
                title=title,
                url=card["url"],
                image_url=card["image"],
                variants=[ProductVariant(
                    title=title,
                    price=price,
                    compare_at_price=old_price if old_price and old_price > price else None,
                    weight_kg=weight_kg,
                    price_per_kg=self.calculate_price_per_kg(price, weight_kg),
                    available=card["available"],
                    url=card["url"],
                )],
            ))
        return products
