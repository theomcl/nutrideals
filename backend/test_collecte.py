"""Offline checks of what a failed scrape does to the catalogue. Run: cd backend && python -m unittest"""

import os
import unittest
from datetime import datetime, timedelta
from unittest.mock import Mock, patch

os.environ["DATABASE_URL"] = "sqlite:///unused.db"  # set before the import: never the real database

import requests
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from core.database import Base, PriceHistoryDB, ProductDB, ProductVariantDB, save_scraped_products
from scrapers.base_scraper import ProductVariant, ScrapedProduct
from scrapers.custom_scraper import ProzisScraper
from scrapers.shopify_scraper import ShopifyScraper, UcpScraper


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

    def test_unreadable_label_keeps_the_last_score(self):
        rated = product("B", 0)
        rated.quality = {"score": 70, "read_on": "2026-12-27"}
        everything = [product("A", n) for n in range(4)]
        self.save(everything + [rated])
        self.save(everything + [product("B", 0)])
        self.assertEqual(self.session.query(ProductDB.quality).filter_by(brand="B").scalar()["score"], 70)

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

    def test_history_keeps_promotions_and_stock(self):
        promo = product("B", 0)
        promo.variants[0].compare_at_price, promo.variants[0].available = 40.0, False
        self.save([product("A", n) for n in range(4)] + [promo])
        rows = {r.variant_url[8]: (r.compare_at_price, r.available) for r in self.session.query(PriceHistoryDB)}
        self.assertEqual(rows, {"A": (None, True), "B": (40, False)})



def answer(content="", status=200):
    return Mock(status_code=status, text=content, **{"json.return_value": content})


SITEMAP_INDEX = "<loc>https://x.test/sitemap_products_1.xml?from=1&amp;to=2</loc>"


def sitemap(*products):
    return "".join(
        f"<url><loc>https://x.test/{handle}</loc><image:image><image:title>{title}</image:title></image:image></url>"
        for handle, title in products
    )


@patch("scrapers.shopify_scraper.time.sleep", Mock())
class BoutiquesTest(unittest.TestCase):
    def scraper(self, *answers, cls=ShopifyScraper):
        scraper = cls("X", "https://x.test")
        scraper.session = Mock(**{"request.side_effect": answers})
        return scraper

    def test_sitemap_gives_each_candidate_once(self):
        scraper = self.scraper(answer(SITEMAP_INDEX), answer(sitemap(
            ("products/designer", "Designer Whey &amp; Co"), ("en/products/designer", "Designer Whey"),
            ("products/shaker", "Protein Shaker"), ("products/magnesium", "Magnésium"),
            ("products/foreign-whey", "Whey"),
        )), answer({"title": "Designer Whey"}), answer(status=404))
        self.assertEqual(scraper.fetch_data(), [{"title": "Designer Whey"}])
        self.assertEqual(scraper.session.request.call_args_list[1].args[1], "https://x.test/sitemap_products_1.xml?from=1&to=2")

    def test_unreadable_page_is_not_the_end_of_the_catalogue(self):
        whey = answer(sitemap(("products/whey", "Whey")))
        for answers in (
            [answer(status=403)], [answer(status=429)] * 4, [requests.ConnectionError("réseau")] * 4,
            [answer(SITEMAP_INDEX), answer("")], [answer(SITEMAP_INDEX), whey, answer(status=403)],
        ):
            with self.assertRaises(RuntimeError):
                self.scraper(*answers).fetch_data()
        busy = self.scraper(answer(status=429), answer(SITEMAP_INDEX), whey, answer({"title": "Whey"}))
        self.assertEqual(len(busy.fetch_data()), 1)

    def test_label_from_the_page_then_from_the_ones_read_by_hand(self):
        table = answer("<html><body><p>Glucides 5 g dont sucres 2 g Protéines 80 g Sel 1 g</p></body></html>")
        empty = answer("<html><body><p>Une whey savoureuse</p></body></html>")
        gone = Mock(status_code=404, **{"raise_for_status.side_effect": requests.HTTPError("404")})
        label = {"read_on": "2020-01-01", "proteins": [75], "sugars": [3], "ingredients": None, "added_share": 0,
                 "aminogram": True, "milk_origin": False, "lab_tests": False}
        products = [ScrapedProduct(brand="X", title=name, url=f"https://x.test/{name}") for name in "abcd"]
        with patch.dict("core.quality_scorer.LABELS", {"https://x.test/b": label, "https://x.test/c": label}), \
                patch("builtins.print") as log:
            self.scraper(table, empty, gone, empty).add_quality(products)
        self.assertEqual([p.quality and p.quality["protein"]["value"] for p in products], [80, 75, 75, None])
        warnings = [call.args[0] for call in log.call_args_list if call.args[0].startswith("::warning::")]
        self.assertEqual(["à vérifier" in w for w in warnings], [True, True, False])  # b and c are old, d is missing

    def test_ucp_reads_every_flavour(self):
        def variant(n, title, amount, currency="EUR"):
            return {"id": f"gid://shopify/ProductVariant/{n}", "title": title, "availability": {"available": n == 1},
                    "price": {"amount": amount, "currency": currency}, "list_price": {"amount": 7095, "currency": currency}}

        def ucp(**content):
            return answer({"result": {"structuredContent": content}})

        whey = {"id": "gid://shopify/Product/9", "title": "Whey Native", "handle": "whey-native", "description": {},
                "options": [{"name": "Saveur", "values": [{"label": "Vanille"}, {"label": "Nature"}]}]}
        found = ucp(products=[whey, {"title": "Créatine"}])
        scraper = self.scraper(found, ucp(product={"variants": [variant(1, "Vanille / 1.00 kg", 6395)]}),
                               ucp(product={"variants": [variant(2, "Nature / 500 g", 3495)]}), cls=UcpScraper)
        product, = scraper.scrape()
        self.assertEqual(product.url, "https://x.test/products/whey-native")
        self.assertEqual([(v.id, v.price, v.compare_at_price, v.price_per_kg, v.available) for v in product.variants],
                         [("1", 63.95, 70.95, 63.95, True), ("2", 34.95, 70.95, 69.9, False)])

        dollars = ucp(product={"variants": [variant(1, "Vanille", 6395, "USD")]})
        for answers in ([ucp(products=[])], [answer({"error": {"code": -32603}})], [found, dollars, dollars]):
            with self.assertRaises(RuntimeError):
                self.scraper(*answers, cls=UcpScraper).fetch_data()

    def test_prozis_keeps_its_tubs_at_the_price_paid(self):
        def card(title, price, old="", label=""):
            crossed = f'<span class="price crossed">{old}</span>' if old else ""
            return (f'<a class="product-card list-item" href="/fr/fr/prozis/{title.replace(" ", "-")}"><img src="https://x.test/i">'
                    f'<p>{label}</p><span class="price">{price}</span>{crossed}<div class="card-name">{title}</div></a>')

        def category(*cards, total=None):
            page = f'<body>{"".join(cards)}<script>{{"pagination":{{"total":{total or len(cards)},"pageSize":48}}}}</script></body>'
            return answer({"data": {"rawHtml": page, "metadata": {"statusCode": 200}}})

        whey = card("Real Whey 907g", "€34.99", "€1,049.99")
        pages = [
            category(whey, card("Whey Prime 1000 g", "€30.99", label="INDISPONIBLE"), card("Sachet Real Whey 30g x 3", "€6.99")),
            category(whey, card("Real Whey 907g Opportunity", "€25.00", "€49.99"), card("Whey + Creatine 907g", "€33.59")),
            category(card("Clear Whey Isolate - Cola 500 g", "€27.99"), card("Xtreme Whey - ULTIMATE SERIES 1814g", "€62.39")),
        ]
        with patch("scrapers.custom_scraper.requests.post", side_effect=pages) as post:
            products = ProzisScraper().scrape()
        self.assertEqual(post.call_count, 3)  # each call costs a credit
        self.assertEqual([(p.title, p.variants[0].price, p.variants[0].compare_at_price, p.variants[0].available) for p in products], [
            ("Real Whey - 907g", 34.99, 1049.99, True), ("Whey Prime - 1000 g", 30.99, None, False),
            ("Clear Whey Isolate - 500 g Cola", 27.99, None, True), ("Xtreme Whey ULTIMATE SERIES - 1814g", 62.39, None, True),
        ])
        self.assertEqual(products[0].url, "https://www.prozis.com/fr/fr/prozis/Real-Whey-907g")

        blocked = answer({"data": {"rawHtml": "", "metadata": {"statusCode": 403}}})
        for page in (category(whey, total=2), category(), blocked, answer("quota", status=402), category(card("Whey 900g", ""))):
            with patch("scrapers.custom_scraper.requests.post", return_value=page), self.assertRaises(RuntimeError):
                ProzisScraper().scrape()


if __name__ == "__main__":
    unittest.main()
