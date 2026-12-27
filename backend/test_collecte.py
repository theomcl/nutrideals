"""Offline checks of what a failed scrape does to the catalogue. Run: cd backend && python -m unittest"""

import os
import unittest
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

os.environ["DATABASE_URL"] = "sqlite:///unused.db"  # set before the import: never the real database

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from core.database import Base, PriceHistoryDB, ProductDB, ProductVariantDB, save_scraped_products
from scrapers.base_scraper import ProductVariant, ScrapedProduct
from scrapers.shopify_scraper import ShopifyScraper


def product(brand, n, price=30.0, variants=("Vanille",)):
    url = f"https://{brand}.test/{n}"
    return ScrapedProduct(brand=brand, title=f"Whey {n}", url=url, min_price=price, variants=[
        ProductVariant(id=v, title=v, price=price, url=f"{url}?variant={v}") for v in variants
    ])


class CollecteTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        self.session = Session(engine, autoflush=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.session.close)
        self.save([product("A", n) for n in range(4)] + [product("B", 0)])

    def save(self, products):
        return save_scraped_products(self.session, products, ["A", "B", "Morte"])

    def urls(self, brand):
        return {url[-1] for (url,) in self.session.query(ProductDB.url).filter_by(brand=brand)}

    def test_normal_run_replaces_the_catalogue(self):
        ids = dict(self.session.query(ProductDB.url, ProductDB.id))
        self.assertEqual(self.save([product("A", n, 25.0, ("Fraise",)) for n in (0, 1, 9)] + [product("B", 0)]), [])
        self.assertEqual(self.urls("A"), {"0", "1", "9"})
        self.assertEqual(self.session.query(ProductDB.id).filter_by(url="https://A.test/0").scalar(), ids["https://A.test/0"])
        titles = self.session.query(ProductVariantDB.title).join(ProductDB).filter(ProductDB.brand == "A")
        self.assertEqual({t for (t,) in titles}, {"Fraise"})

    def test_collapsed_brand_keeps_its_products_and_raises_an_alert(self):
        alerts = self.save([product("A", 0, 25.0)])
        self.assertEqual([a.split(" :")[0] for a in alerts], ["A", "B"])
        self.assertEqual((self.urls("A"), self.urls("B")), ({"0", "1", "2", "3"}, {"0"}))
        self.assertEqual(float(self.session.query(ProductDB.min_price).filter_by(url="https://A.test/0").scalar()), 25.0)
        self.assertEqual(len(self.save([])), 2)

    def test_products_of_a_dead_brand_expire(self):
        old = datetime.utcnow() - timedelta(days=8)
        self.session.query(ProductDB).filter_by(brand="B").update({"updated_at": old})
        self.save([product("A", n) for n in range(4)])
        self.assertEqual((self.urls("A"), self.urls("B")), ({"0", "1", "2", "3"}, set()))

    def test_database_error_leaves_the_catalogue_untouched(self):
        with self.assertRaises(Exception):
            self.save([product("A", 0, 1.0), product("A", 7, variants=("Double", "Double"))])
        self.assertEqual(self.urls("A"), {"0", "1", "2", "3"})
        self.assertEqual(float(self.session.query(ProductDB.min_price).filter_by(url="https://A.test/0").scalar()), 30.0)

    def test_price_history(self):
        earlier = datetime.utcnow().date() - timedelta(days=2)
        self.session.query(PriceHistoryDB).update({"day": earlier})
        self.session.commit()
        for price in (28.0, 25.0):  # two runs on the same day
            self.save([product("A", n, price) for n in range(1, 4)] + [product("B", 0)])
        rows = self.session.query(PriceHistoryDB).order_by(PriceHistoryDB.day)
        self.assertEqual([float(r.price) for r in rows if "A.test/1" in r.variant_url], [30.0, 25.0])
        self.assertEqual([float(r.price) for r in rows if "A.test/0" in r.variant_url], [30.0])  # product gone, history kept

    def test_unreadable_page_is_not_the_end_of_the_catalogue(self):
        scraper = ShopifyScraper("X", "https://example.test")
        full_page = Mock(status_code=200, **{"json.return_value": {"products": [{}] * 50}})
        empty_page = Mock(status_code=200, **{"json.return_value": {"products": []}})
        with patch("scrapers.shopify_scraper.time.sleep"):
            scraper.session = Mock(headers={}, **{"get.side_effect": [full_page, empty_page]})
            self.assertEqual(len(scraper.fetch_data()), 50)
            for failures in ([Mock(status_code=403)], [Mock(status_code=429)] * 4, [OSError("réseau")] * 4):
                scraper.session = Mock(headers={}, **{"get.side_effect": [full_page, *failures]})
                with self.assertRaises(RuntimeError):
                    scraper.fetch_data()


if __name__ == "__main__":
    unittest.main()
