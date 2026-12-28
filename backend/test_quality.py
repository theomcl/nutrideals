"""Offline checks of the quality score. Run: cd backend && python -m unittest"""

import unittest

from core.quality_scorer import rate, read_page


def page(ingredients, protein="80 g", sugars="2 g", more=""):
    table = f"<p>Glucides 5 g dont sucres {sugars} Protéines {protein} Sel 1 g</p>" if protein else ""
    return f"<html><body><p>Ingrédients : {ingredients}</p>{table}<p>{more}</p></body></html>"


def score(*args, **kwargs):
    return rate(read_page(page(*args, **kwargs)))


PLAIN = "Isolat de protéines de lactosérum, arômes, sel, édulcorant (sucralose)."


class QualityTest(unittest.TestCase):
    def test_points(self):
        quality = score(PLAIN, more="Aminogramme Leucine 10 g. Testé par un laboratoire indépendant. Lait issu de France.")
        self.assertEqual(quality["points"], {"protein": [24.0, 40], "composition": [27.0, 30], "transparency": [30, 30]})
        self.assertEqual((quality["score"], quality["facts_read"], quality["sweeteners"]), (81, 7, ["sucralose"]))

    def test_added_aminos_do_not_inflate_the_protein_rate(self):
        stretched = score("Isolat de protéines de lactosérum, créatine 15 %, L-glutamine 3,5 %, arômes.", "89 g")
        self.assertEqual((stretched["protein"]["label"], stretched["protein"]["value"]), (89, 70.5))
        self.assertEqual(stretched["added"], ["créatine", "glutamine"])
        self.assertLess(stretched["score"], score(PLAIN, "80 g")["score"])

    def test_milk_protein_counts_as_another_protein_only_next_to_whey(self):
        self.assertEqual(score("Concentré de lactosérum, protéines de lait, arômes, sel.")["added"], ["protéines de lait"])
        self.assertEqual(score("Isolat de lactosérum, crème [coco, protéines de lait], sel, arômes.")["added"], [])
        alone = score("Isolat de protéines de lait, arômes, sel.")
        self.assertEqual((alone["added"], alone["transparency"]["whey_type"]), ([], False))

    def test_plain_whey_without_additives(self):
        quality = score("Concentrat de protéine de lactosérum (100%). Fabriqué dans une usine qui utilise du soja.")
        self.assertEqual((quality["added"], quality["sweeteners"]), ([], []))

    def test_nothing_is_guessed(self):
        self.assertIsNone(score(PLAIN, protein=None))
        self.assertIsNone(score(PLAIN, protein="24 g"))  # a serving, not 100 g
        facts = read_page("<html><body><p>Une whey savoureuse</p></body></html>")
        partial = rate({**facts, "source": "openfoodfacts", "proteins": [80], "sugars": [2]})
        self.assertIsNone(partial["points"]["transparency"])
        self.assertIsNone(partial["sweeteners"])
        self.assertEqual((partial["score"], partial["facts_read"]), (65, 2))


if __name__ == "__main__":
    unittest.main()
