// Run: cd frontend && node --experimental-strip-types --test src/lib/catalogue.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { groupProducts, sortFamilies, splitTitle } from './catalogue.ts';

const product = (title, variants, protein_score = 7) => ({
  brand: 'X', title, protein_score,
  product_variants: variants.map(([flavor, weight_kg, price_per_kg, available = true]) => ({
    title: flavor ?? 'Default Title', flavor, weight_kg, price_per_kg, available, price: 10,
  })),
});

test('shop titles are split into whey name and limited edition', () => {
  for (const [title, expected] of [
    ['Iso Whey Zero - 908 g Panettone', ['Iso Whey Zero', 'Panettone']],
    ['Iso Whey Zero poudre de protéine isolat - 1816 g', ['Iso Whey Zero', '']],
    ['Iso Whey Zero Black - 908 g', ['Iso Whey Zero Black', '']],
    ['Whey ChestNico', ['Whey ChestNico', '']],
  ]) assert.deepEqual(splitTitle(title), expected);
});

test('one family per whey, with readable flavours', () => {
  const families = groupProducts([
    product('Iso Whey - 908 g', [['fraise', 0.908, 77]]),
    product('Iso Whey - 908 g Panettone', [[null, 0.908, 77]]),
    product('Iso Whey Black - 908 g', [['Sachet de 1 kg / Chocolat', 1, 80], [null, 1, 81]]),
    product('Empty', []),
  ]);
  assert.deepEqual(families.map((f) => [f.name, f.offers.map((o) => o.flavorLabel)]), [
    ['Iso Whey', ['Fraise', 'Panettone']],
    ['Iso Whey Black', ['Chocolat', 'Goût unique']],
  ]);
});

test('the displayed price is one you can buy', () => {
  const [family] = groupProducts([
    product('A - 3000 g', [['a', 3, 43, false]]), product('A - 5 kg', [['a', 5, 30]]),
    product('A - 900 g', [['a', 0.9, 55], ['b', 0.9, null]]),
  ]);
  assert.equal(family.best.price_per_kg, 55);
});

test('sold-out wheys come last in every sort', () => {
  const families = groupProducts([
    product('Sold out', [['a', 1, 10, false]], 10), product('Cheap', [['a', 1, 40]], 6), product('Good', [['a', 1, 50]], 9),
  ]);
  assert.deepEqual(sortFamilies(families, 'price').map((f) => f.name), ['Cheap', 'Good', 'Sold out']);
  assert.deepEqual(sortFamilies(families, 'score').map((f) => f.name), ['Good', 'Cheap', 'Sold out']);
});
