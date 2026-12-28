"""
NutriDeals quality score: what the powder is worth, whatever its price and its brand.

40 points for the protein rate, 30 for the composition, 30 for the transparency of the shop.
Only published figures count. What could not be read is left out of the total instead of being
guessed, and a whey without a known protein rate gets no score at all.
"""

import html
import json
import re
from datetime import date
from statistics import median
from typing import Any, Dict, List, Optional

import requests
from lxml import html as lxml_html

# 65 % of protein or less gives 0 point, 90 % or more gives them all
PROTEIN_POINTS, PROTEIN_LOW, PROTEIN_HIGH = 40, 65, 90
# 10 g of sugars per 100 g or more gives 0 point
SUGAR_POINTS, SUGAR_MAX = 15, 10
# Lost when the powder is stretched with cheaper aminos or other proteins
PURITY_POINTS = 15
# For each of the five facts below
FACT_POINTS = 6

NUMBER = r"<?\s*(\d+(?:[.,]\d+)?)\s*g\b"
NUTRITION_TABLE = re.compile(rf"Glucides(.{{0,160}}?)Prot[ée]ines?\s*:?\s*{NUMBER}", re.IGNORECASE)
SUGARS_IN_BRACKETS = re.compile(rf"\(dont sucres\).{{0,15}}?\({NUMBER}", re.IGNORECASE)
SUGARS = re.compile(rf"sucres?\s*:?\s*{NUMBER}", re.IGNORECASE)

WHEY_TYPE = re.compile(r"(?:isol[aâ]t|concentr\w*|hydroly\w*)[^,]{0,25}(?:lactos[ée]rum|whey|petit-lait)", re.IGNORECASE)
WHEY = re.compile(r"lactos[ée]rum|\bwhey\b|petit-lait", re.IGNORECASE)
MILK_PROTEIN = re.compile(r"prot[ée]ines? (?:de |du )lait\b", re.IGNORECASE)
INGREDIENTS = re.compile(r"Ingr[ée]dients?\b(?=.{0,80}?(?:isol[aâ]t|concentr|hydroly|prot[ée]ine|lactos[ée]rum))", re.IGNORECASE)
STARTS_WITH_WHEY = re.compile(r"\s*:?\s*(?:isol[aâ]t|concentr\w*|hydroly\w*|prot[ée]ines?) d", re.IGNORECASE)
INGREDIENTS_END = re.compile(r"Valeurs? nutri|Aminogramme|Glucides|Conseils? d.utilisation|\bAvis\b", re.IGNORECASE)
ADDITIVE = re.compile(r"ar[oô]me|[ée]dulcorant|[ée]mulsifiant|l[ée]cithine|[ée]paississant", re.IGNORECASE)
ADDED = {
    "créatine": r"[ck]r[ée]atine?\b",
    "glutamine": r"glutamine?\b",
    "glycine": r"\bglycine?\b",
    "taurine": r"taurine?\b",
    "arginine": r"arginine?\b",
    "BCAA": r"\bbcaa\b|leucine?\b|\bvaline?\b",
    "collagène": r"collag|g[ée]latine",
    "protéines végétales": r"prot[ée]ines? (?:de |d.)?(?:soja|pois|riz|bl[ée])\b",
}
SWEETENERS = {
    "sucralose": r"sucralose",
    "acésulfame-K": r"ac[ée]sulfame",
    "aspartame": r"aspartame",
    "cyclamate": r"cyclamate",
    "saccharine": r"saccharine?\b",
    "stévia": r"st[ée]via|st[ée]viol",
    "érythritol": r"[ée]rythritol",
    "xylitol": r"xylitol",
}
# Same powders as ADDED, with the share printed next to them: "L-glutamine 3,5 %"
ADDED_SHARE = re.compile(
    r"\b(cr[ée]atine|glutamine|glycine|taurine|arginine|leucine|isoleucine|valine)\b[^,;%]{0,25}?\s(\d+(?:[.,]\d+)?)\s*%",
    re.IGNORECASE,
)

AMINOGRAM = re.compile(r"Leucine\s*:?\s*\d", re.IGNORECASE)
MILK_ORIGIN = re.compile(
    r"\b(?:lait|whey|lactos[ée]rum|vaches)\b[^.]{0,60}\b(?:origine|provenan\w+|issue?s?|collect[ée]\w*|[ée]lev[ée]e?s)\b[^.]{0,40}"
    r"\b(?:France|fran[çc]ais\w*|Irlande|irlandais\w*|Allemagne|Pays-Bas|Danemark|Autriche|Europe|europ[ée]en\w*)\b",
    re.IGNORECASE,
)
LAB_TESTS = re.compile(
    r"laboratoires?[^.]{0,30}ind[ée]pendant|unabh[äa]ngig\w*[^.]{0,20}labor|analyses? (?:microbiologique|m[ée]taux)"
    r"|informed[ -]sport|cologne list|k[öo]lner liste",
    re.IGNORECASE,
)

OPEN_FOOD_FACTS_URL = "https://world.openfoodfacts.org/api/v2/search"


def to_float(number: str) -> float:
    return float(number.replace(",", "."))


def page_text(page: str) -> str:
    """Visible text of a product page, with the label some shops only keep in a script."""
    tree = lxml_html.fromstring(page.encode("utf-8"), parser=lxml_html.HTMLParser(encoding="utf-8"))
    for element in tree.xpath("//script|//style|//noscript|//svg|//header|//footer|//nav"):
        element.drop_tree()
    parts = list(tree.itertext())

    for rows in re.findall(r'"detail_nutritionnel":\s*(\[.*?\])', page, re.DOTALL):
        parts += [f"{row['title']} {row['value']} {row['unit']}" for row in json.loads(rows)]
    for ingredients in re.findall(r'"ingredients":\s*("(?:[^"\\]|\\.)*")', page):
        parts.append("Ingrédients : " + re.sub(r"<[^>]+>", "", html.unescape(json.loads(ingredients, strict=False))))
    return re.sub(r"\s+", " ", " ".join(parts))


def find_ingredients(text: str) -> Optional[str]:
    """The ingredient list, told from the word "ingrédients" in a sentence by its commas and additives."""
    for match in INGREDIENTS.finditer(text):
        block = text[match.end():match.end() + 1500]
        end = INGREDIENTS_END.search(block)
        block = block[:end.start()] if end else block
        has_additives = ADDITIVE.search(block[:400])
        if STARTS_WITH_WHEY.match(block):
            # A plain whey has a single ingredient, and the list stops at the first full stop
            return block if has_additives else block.split(".")[0]
        if has_additives and block[:400].count(",") >= 2:
            return block
    return None


def names_found(patterns: Dict[str, str], text: str) -> List[str]:
    return [name for name, pattern in patterns.items() if re.search(pattern, text, re.IGNORECASE)]


def added_share(text: str) -> float:
    """Percentage of the powder made of added aminos and creatine, as far as the label tells it."""
    shares: Dict[str, List[float]] = {}
    for name, share in ADDED_SHARE.findall(text):
        shares.setdefault(name.lower().replace("é", "e"), []).append(to_float(share))
    return sum(median(values) for values in shares.values())


def read_page(page: str) -> Dict[str, Any]:
    """What the shop publishes on the product page. One nutrition table per flavour, most of the time."""
    text = page_text(page)
    proteins, sugars = [], []
    for between, protein in NUTRITION_TABLE.findall(text):
        # Below 40 g it is the column of a serving, not of 100 g
        if 40 <= to_float(protein) <= 98:
            proteins.append(to_float(protein))
            if sugar := SUGARS_IN_BRACKETS.search(between) or SUGARS.search(between):
                sugars.append(to_float(sugar[1]))
    return {
        "source": "shop",
        "proteins": proteins,
        "sugars": sugars,
        "ingredients": (ingredients := find_ingredients(text)),
        "added_share": added_share(text) if ingredients else 0,
        "aminogram": bool(AMINOGRAM.search(text)),
        "milk_origin": bool(MILK_ORIGIN.search(text)),
        "lab_tests": bool(LAB_TESTS.search(text)),
    }


def read_open_food_facts(barcodes: List[str], user_agent: str) -> Dict[str, Dict[str, float]]:
    """Protein and sugars per 100 g by barcode, from the open database (licence ODbL, to be credited)."""
    response = requests.get(
        OPEN_FOOD_FACTS_URL,
        params={"code": ",".join(barcodes), "fields": "code,nutriments", "page_size": len(barcodes)},
        headers={"User-Agent": user_agent},
        timeout=30,
    )
    response.raise_for_status()
    found = {}
    for product in response.json()["products"]:
        nutriments = product.get("nutriments", {})
        protein = nutriments.get("proteins_100g")
        if protein is not None and 40 <= protein <= 98:
            found[product["code"]] = {"protein": protein, "sugars": nutriments.get("sugars_100g")}
    return found


def rate(facts: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Turns the facts into points. Returns None when the protein rate is unknown."""
    proteins, sugars, ingredients = facts["proteins"], facts["sugars"], facts["ingredients"]
    if not proteins:
        return None

    # Labels count added aminos and creatine as protein: the rate is taken without them
    label_protein = median(proteins)
    protein = label_protein - facts["added_share"]
    share = (protein - PROTEIN_LOW) / (PROTEIN_HIGH - PROTEIN_LOW)
    points = {"protein": [PROTEIN_POINTS * min(1, max(0, share)), PROTEIN_POINTS]}

    composition = []
    if sugars:
        composition.append([SUGAR_POINTS * max(0, 1 - median(sugars) / SUGAR_MAX), SUGAR_POINTS])
    added = sweeteners = None
    if ingredients:
        added = names_found(ADDED, ingredients)
        # Next to whey it is another protein, mostly casein. Alone, some shops only mean whey by it
        # (square brackets hold the recipe of a creamer, where it is only a trace)
        if WHEY.search(ingredients) and MILK_PROTEIN.search(re.sub(r"\[[^\[\]]*\]", "", ingredients)):
            added.append("protéines de lait")
        sweeteners = names_found(SWEETENERS, ingredients)
        if not sweeteners and re.search(r"[ée]dulcorant", ingredients, re.IGNORECASE):
            sweeteners = ["non précisé"]
        composition.append([0 if added else PURITY_POINTS, PURITY_POINTS])
    points["composition"] = [sum(p for p, _ in composition), sum(m for _, m in composition)] if composition else None

    # Judged only when the page itself could be read: a page we fail to read is not an opaque shop
    transparency = None
    if facts["source"] == "shop" or ingredients:
        transparency = {
            "ingredients": bool(ingredients),
            "whey_type": bool(ingredients and WHEY_TYPE.search(ingredients)),
            "aminogram": facts["aminogram"],
            "milk_origin": facts["milk_origin"],
            "lab_tests": facts["lab_tests"],
        }
    points["transparency"] = [FACT_POINTS * sum(transparency.values()), FACT_POINTS * 5] if transparency else None

    known = [p for p in points.values() if p]
    return {
        "score": round(100 * sum(p for p, _ in known) / sum(m for _, m in known)),
        "source": facts["source"],
        "read_on": date.today().isoformat(),
        "points": {name: [round(p[0], 1), p[1]] if p else None for name, p in points.items()},
        "protein": {
            "value": round(protein, 1), "label": round(label_protein, 1),
            "min": round(min(proteins), 1), "max": round(max(proteins), 1),
        },
        "sugars": round(median(sugars), 1) if sugars else None,
        "added": added,
        "sweeteners": sweeteners,
        "transparency": transparency,
        # Protein, sugars and the five facts of transparency
        "facts_read": 1 + bool(sugars) + (sum(transparency.values()) if transparency else 0),
    }
