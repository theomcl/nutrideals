"""Offline checks of the catalogue filter and net weights. Run: cd backend && python -m unittest"""

import unittest
from unittest.mock import Mock

from core.protein_scorer import extract_or_estimate_protein_metrics
from scrapers.base_scraper import BaseScraper
from scrapers.shopify_scraper import ShopifyScraper


def item(title, variants, product_type="", tags=()):
    return {
        "title": title, "handle": "x", "product_type": product_type, "tags": list(tags),
        "body_html": "whey",
        "variants": [{"id": i, "title": t, "price": p, "grams": g} for i, (t, p, g) in enumerate(variants, 1)],
    }


class CatalogueTest(unittest.TestCase):
    def test_weight(self):
        for text, expected in {
            "Sachet de 500 g / Orange": 0.5, "2,27kg": 2.27, "2 x 1000g": 2.0,
            "25g de protéines - 1kg": 1.0, "480.0 g": 0.48, "8 x 330ml": None, "": None,
        }.items():
            self.assertEqual(BaseScraper.parse_weight_in_kg(text), expected, text)

    def test_only_single_whey_powders(self):
        valid = BaseScraper.is_valid_whey_product
        self.assertTrue(valid("Iso Whey Zero - 908 g", "Proteines"))
        self.assertTrue(valid("Designer Protein Extra Creamy", "", ["wheycollection"]))
        self.assertTrue(valid("Whey Isolate", "", ["bundle"]))
        for title, kind, tags in [
            ("Vegan Protein - 500 g", "Proteines", []), ("Zero Drops gouttes aromatisantes - 50 ml", "", ["whey"]),
            ("Protein Starter Kit", "", ["whey"]), ("Fitness Essential Set", "bundle", ["whey"]),
            ("Discovery Bundle", "bundle", ["whey"]), ("Designer Protein Shake", "", []),
            ("Protein Ice Cream - 500 g", "Proteines", ["feherje_ Protéine de lactosérum"]),
        ]:
            self.assertFalse(valid(title, kind, tags), title)

    def test_net_weight_beats_shipping_weight(self):
        scraper = ShopifyScraper("X", "https://example.test")
        product, = scraper.parse_products([item("Clear Whey", [
            ("Sachet de 500 g / Cookie", "39.90", 600), ("8 x 330ml", "16.73", 2746),
            ("Pack de 12 canettes / Pomme", "32.90", 0), ("Fraise / 8 bouteilles", "20.90", 0),
        ])])
        self.assertEqual([(v.weight_kg, v.price_per_kg) for v in product.variants], [(0.5, 79.8)])

    def test_official_weight_when_titles_have_none(self):
        scraper = ShopifyScraper("X", "https://example.test")
        scraper.session = Mock()
        scraper.session.get.return_value.json.return_value = {"variants": [
            {"id": 1, "unit_price_measurement": {"quantity_value": "750.0", "quantity_unit": "g"}},
        ]}
        product, = scraper.parse_products([item("Whey Isolate", [("Chocolat", "44.90", 0), ("Vanille", "44.90", 900)])])
        self.assertEqual([v.price_per_kg for v in product.variants], [59.87, None])
        scraper.session.get.assert_called_once()

    def test_brand_does_not_change_protein_score(self):
        scores = {extract_or_estimate_protein_metrics("Whey", "bcaa", b)["protein_score"] for b in ("ESN", "Prozis", "X")}
        self.assertEqual(len(scores), 1)


if __name__ == "__main__":
    unittest.main()
