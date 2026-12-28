"""
Base Scraper Architecture for NutriDeals
Standardized interface, Pydantic models, strict 100% Pure Whey filtering rules,
and <= 4kg reference price filtering.
"""

from abc import ABC, abstractmethod
from datetime import date
import re
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

try:
    from core.quality_scorer import rate, stored_label
except ImportError:
    from backend.core.quality_scorer import rate, stored_label


# Category taxonomy for NutriDeals supplement engine
VALID_CATEGORIES = [
    "whey",
    "creatine",
    "pre_workout",
    "electrolytes",
    "creme_de_riz",
    "citrulline",
    "glycerol",
    "multivitamines"
]


class ProductVariant(BaseModel):
    id: Optional[str] = None
    title: str
    flavor: Optional[str] = None
    price: float
    compare_at_price: Optional[float] = None
    weight_kg: Optional[float] = None
    price_per_kg: Optional[float] = None
    sku: Optional[str] = None
    available: bool = True
    url: Optional[str] = None


class ScrapedProduct(BaseModel):
    brand: str
    title: str
    url: str
    image_url: Optional[str] = None
    category: str = "whey"
    variants: List[ProductVariant] = Field(default_factory=list)
    min_price: float = 0.0
    min_price_per_kg: Optional[float] = None
    # What core.quality_scorer.rate() returns
    quality: Optional[Dict[str, Any]] = None


class BaseScraper(ABC):
    """
    Abstract Base Scraper establishing template method and strict 100% Pure Whey filtering rules.
    """

    # 1. Strict Blacklist for Non-Supplements, Apparel, Snacks, Gainers, Caseins & Non-Whey
    BLACK_LIST_KEYWORDS = [
        # Apparel & Accessories
        "leggings", "legging", "shorts", "short", "t-shirt", "tshirt", "shirt",
        "hoodie", "fleece", "jacket", "women", "men", "shaker", "pillbox", "strap",
        "belt", "gourde", "serviette", "ceinture", "bande", "casquette", "sac",
        "bottle", "mug", "cup", "ebook", "livre", "pantalon", "boite-a-pilules",
        "chaussettes", "gants", "towel", "bag", "beanie", "socks",
        # Solid Snacks, Food, Spreads, Drinks & Meals
        "bar", "barre", "bars", "crispy", "cookie", "cookies", "snack", "snacks",
        "peanut butter", "peanut", "beurre", "spread", "tartiner", "pancake", "pancakes",
        "wafer", "sauce", "syrup", "drip", "crunchy", "pâte", "oat", "oats", "oatmeal",
        "avena", "avoine", "farine", "porridge", "brownie", "pudding", "cold brew",
        "starterkit", "box", "pack", "duo", "muesli", "granola", "chips", "biscuit",
        "cake", "bread", "pain", "jam", "butter", "nutchoc", "kaffee", "coffee",
        "chocolat chaud", "hot chocolate", "latte", "flexpresso", "gélules", "gélule", 
        "capsules", "capsule", "caps", "fibre", "fiber",
        # Gainers & Mass Formula
        "gainer", "hard gainer", "lean gainer", "musclemasse",
        # Caséines & Non-Whey Proteins
        "casein", "caséine", "micellar", "micellaire", "milk protein", "pure milk",
        "egg", "musclewhegg", "oeuf", "soja", "soy", "matcha",
        # Other Non-Whey Supplements
        "amino", "bcaa", "creatine", "créatine", "collagène", "collagen", "peptistrong"
    ]

    # Lots, accessories and plant proteins, looked up in title and product type only
    # (a tag such as "bundle" may just mean "also sold in a bundle")
    EXCLUDED_PATTERN = re.compile(
        r'\b(bundle|set|kit|drops|gouttes|vegan|végétale?s?|pois|pea)\b', re.IGNORECASE
    )

    # 2. Whitelist: substring match, so the ESN tag "wheycollection" counts.
    # Not "lactosérum": BioTech USA tags its ice cream and diet shake with it.
    WHEY_KEYWORDS = ["whey", "isolat", "hydrolysat", "hydrolyzed"]

    # Drinks are sold per litre and cannot be compared per kg
    LIQUID_PATTERN = re.compile(r'\d\s*(ml|cl|l|litres?)\b|\b(bouteilles?|canettes?)\b', re.IGNORECASE)

    # Minimum threshold weight for bulk tubs/bags (rejects 30g sachets or samples)
    MIN_WEIGHT_KG = 0.35  # 350 grams

    # Maximum reference weight for main card price/kg calculation (excludes >4kg bulk wholesale formats)
    MAX_REFERENCE_WEIGHT_KG = 4.0  # 4 kg

    # Recipes change: a label read by hand is worth checking twice a year
    MAX_LABEL_AGE_DAYS = 180

    def __init__(self, brand_name: str, base_url: str):
        self.brand_name = brand_name
        self.base_url = base_url.rstrip("/")

    @classmethod
    def is_blacklisted(cls, text: str) -> bool:
        """
        Checks if text contains any blacklisted term.
        """
        if not text:
            return False
        clean_text = text.lower()
        for term in cls.BLACK_LIST_KEYWORDS:
            pattern = r'\b' + re.escape(term) + r'\b'
            if re.search(pattern, clean_text):
                return True
        return False

    @classmethod
    def is_valid_whey_product(cls, title: str, product_type: str = "", tags: Optional[List[str]] = None) -> bool:
        """
        Keeps whey powders sold on their own. The description is ignored on purpose:
        vegan proteins and accessories mention whey there too.
        """
        name = f"{title} {product_type}"
        header_text = f"{name} {' '.join(tags or [])}".lower()

        if cls.is_blacklisted(header_text) or cls.EXCLUDED_PATTERN.search(name):
            return False
        return any(kw in header_text for kw in cls.WHEY_KEYWORDS)

    @staticmethod
    def parse_weight_in_kg(text: Optional[str]) -> Optional[float]:
        """
        Parses weight strings into float kg (e.g., '1000g', '2.27kg', '2 x 900 g').
        Keeps the largest weight, so '25g de protéines - 1kg' gives 1 kg.
        """
        matches = re.findall(
            r'(?:(\d+)\s*x\s*)?(\d+(?:[\.,]\d+)?)\s*(kg|kilos?|g|grammes?|grams|lbs?)\b',
            text or "",
            re.IGNORECASE
        )
        weights = []
        for count, value, unit in matches:
            unit = unit.lower()
            factor = 1.0 if unit.startswith("k") else 0.453592 if unit.startswith("lb") else 0.001
            weights.append(int(count or 1) * float(value.replace(",", ".")) * factor)
        return round(max(weights), 3) if weights else None

    @staticmethod
    def detect_category(title: str, tags: Optional[List[str]] = None) -> str:
        """Categorizes supplement product. Default is 'whey'."""
        return "whey"

    @staticmethod
    def calculate_price_per_kg(price: float, weight_kg: Optional[float]) -> Optional[float]:
        """Calculates price per kg (€/kg)."""
        if price and weight_kg and weight_kg > 0:
            return round(price / weight_kg, 2)
        return None

    @abstractmethod
    def fetch_data() -> List[dict]:
        """Fetch raw products/data from target source."""
        pass

    @abstractmethod
    def parse_products(self, raw_items: List[dict]) -> List[ScrapedProduct]:
        """Parse raw items into standardized ScrapedProduct objects."""
        pass

    def read_label(self, product: ScrapedProduct) -> Optional[Dict[str, Any]]:
        """Facts of the label for rate(). By default, the one read by hand in core/labels.json."""
        return stored_label(product.url)

    def add_quality(self, products: List[ScrapedProduct]):
        """Rates each whey, and asks on the run's page for the labels that are missing or old."""
        for product in products:
            facts = self.read_label(product)
            product.quality = rate(facts) if facts else None
            if not product.quality:
                print(f"::warning::{self.brand_name} : étiquette à relever pour {product.title} ({product.url})")
            elif (date.today() - date.fromisoformat(facts["read_on"])).days > self.MAX_LABEL_AGE_DAYS:
                print(f"::warning::{self.brand_name} : étiquette du {facts['read_on']} à vérifier pour {product.title} ({product.url})")
        print(f"[{self.brand_name}] {sum(bool(p.quality) for p in products)} product(s) rated out of {len(products)}.")

    def scrape(self) -> List[ScrapedProduct]:
        """
        Template method executing standard scraping lifecycle.
        Filters reference min_price and min_price_per_kg exclusively for variants <= 4.0 kg.
        """
        print(f"[{self.brand_name}] Starting 100% Pure Whey scraping from {self.base_url}...")
        raw_data = self.fetch_data()
        products = self.parse_products(raw_data)

        valid_products = []
        for prod in products:
            if not prod.variants:
                continue

            # Reference variants for main card (<= 4.0 kg)
            ref_variants = [
                v for v in prod.variants 
                if v.price > 0 and (v.weight_kg is None or v.weight_kg <= self.MAX_REFERENCE_WEIGHT_KG)
            ]

            if not ref_variants:
                # Fallback to all variants if all are > 4kg
                ref_variants = [v for v in prod.variants if v.price > 0]

            if ref_variants:
                prod.min_price = min(v.price for v in ref_variants)
                ref_pkg = [v.price_per_kg for v in ref_variants if v.price_per_kg and v.price_per_kg > 0]
                if ref_pkg:
                    prod.min_price_per_kg = min(ref_pkg)

            valid_products.append(prod)

        self.add_quality(valid_products)
        print(f"[{self.brand_name}] Scraped {len(valid_products)} 100% pure whey products with {sum(len(p.variants) for p in valid_products)} total variants.")
        return valid_products
