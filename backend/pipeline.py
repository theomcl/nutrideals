"""
NutriDeals Main Scraping Orchestrator
Executes all brand scrapers (Shopify + Prozis) with strict Whey filtering,
displays clean summary, and persists validated dataset into Supabase.
"""

import sys
import time
from collections import Counter
from datetime import date
from typing import List, Dict, Any
from scrapers.base_scraper import ScrapedProduct
from scrapers.shopify_scraper import ShopifyScraper, UcpScraper, SHOPIFY_BRANDS
from scrapers.custom_scraper import ProzisScraper
from core.database import init_db, SessionLocal, save_scraped_products


class NutriDealsPipeline:
    """
    Orchestrates web scraping collection across all supplement brands
    and handles automatic Supabase database persistence.
    """

    def __init__(self):
        self.products: List[ScrapedProduct] = []
        self.alerts: List[str] = []

    def run(self, save_to_db: bool = True) -> List[ScrapedProduct]:
        """
        Executes full scraping pipeline. A database error is raised, a brand that
        collapsed ends up in self.alerts.
        """
        start_time = time.time()
        print("=" * 70)
        print("     NUTRIDEALS - COMPLEMENTS ALIMENTAIRES (STRICT WHEY PIPELINE)     ")
        print("=" * 70)

        # 1. Run Shopify Scrapers
        print("\n--- Phase 1: Scraping Shopify Stores (Whey powders only) ---")
        for brand in SHOPIFY_BRANDS:
            try:
                scraper_class = UcpScraper if brand.get("ucp") else ShopifyScraper
                scraper = scraper_class(brand_name=brand["name"], base_url=brand["url"])
                brand_products = scraper.scrape()
                self.products.extend(brand_products)
            except Exception as e:
                print(f"[{brand['name']}] Error running scraper: {e}")

        # 2. Prozis, twice a week. Left out of `brands` on other days, so its products are not touched
        print("\n--- Phase 2: Prozis (Google Shopping offers) ---")
        brands = [brand["name"] for brand in SHOPIFY_BRANDS]
        prozis_scraper = ProzisScraper()
        if not prozis_scraper.api_key:
            print("::warning::Prozis : FIRECRAWL_API_KEY absente, marque non collectée")
        elif date.today().weekday() not in ProzisScraper.DAYS:
            print("[Prozis] Collected on Mondays and Thursdays only.")
        else:
            brands.append("Prozis")
            try:
                self.products.extend(prozis_scraper.scrape())
            except Exception as e:
                print(f"[Prozis] Error running scraper: {e}")

        elapsed = time.time() - start_time
        print("\n" + "=" * 70)
        print(f" Scraping finished in {elapsed:.2f} seconds.")
        print("=" * 70)

        self.display_summary()

        # Brands that were already at zero raise no alert below, so say it on every run
        found = Counter(p.brand for p in self.products)
        for brand in brands:
            if not found[brand]:
                print(f"::warning::{brand} : aucun produit collecté")

        # 3. Persist into Supabase
        if save_to_db:
            print("\n--- Phase 3: Persisting Data to Supabase PostgreSQL ---")
            init_db()
            with SessionLocal() as session:
                self.alerts = save_scraped_products(session, self.products, brands)

        return self.products

    def display_summary(self):
        """
        Prints a clean structured table summary of scraped metrics per brand.
        """
        if not self.products:
            print("\nNo products scraped.")
            return

        brand_stats: Dict[str, Dict[str, Any]] = {}

        for p in self.products:
            b = p.brand
            if b not in brand_stats:
                brand_stats[b] = {
                    "product_count": 0,
                    "variant_count": 0,
                    "min_prices": [],
                    "min_pkg_prices": [],
                    "prot_scores": []
                }
            
            brand_stats[b]["product_count"] += 1
            brand_stats[b]["variant_count"] += len(p.variants)

            if p.min_price > 0:
                brand_stats[b]["min_prices"].append(p.min_price)
            if p.min_price_per_kg and p.min_price_per_kg > 0:
                brand_stats[b]["min_pkg_prices"].append(p.min_price_per_kg)
            if p.protein_score is not None:
                brand_stats[b]["prot_scores"].append(p.protein_score)

        print("\n" + "-" * 72)
        print(f"{'Marque':<16} | {'Produits':<9} | {'Variantes':<10} | {'Prix/kg Min':<12} | {'Score Prot':<12}")
        print("-" * 72)

        total_prods = 0
        total_vars = 0

        for brand, stats in sorted(brand_stats.items()):
            p_count = stats["product_count"]
            v_count = stats["variant_count"]
            total_prods += p_count
            total_vars += v_count

            min_pkg = f"{min(stats['min_pkg_prices']):.2f} €/kg" if stats["min_pkg_prices"] else "N/A"
            avg_prot = f"{sum(stats['prot_scores'])/len(stats['prot_scores']):.1f} / 10" if stats["prot_scores"] else "N/A"

            print(f"{brand:<16} | {p_count:<9} | {v_count:<10} | {min_pkg:<12} | {avg_prot:<12}")

        print("-" * 72)
        print(f"{'TOTAL GLOBAL WHEY':<16} | {total_prods:<9} | {total_vars:<10} | {'-':<12} | {'-':<12} | {'-':<12}")
        print("-" * 72 + "\n")


if __name__ == "__main__":
    pipeline = NutriDealsPipeline()
    pipeline.run()
    for alert in pipeline.alerts:
        print(f"::error::{alert}")
    # A red job is what makes GitHub send an email
    sys.exit(1 if pipeline.alerts else 0)
