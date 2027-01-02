// Run: cd frontend && node --experimental-strip-types --test src/lib/catalogue.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterFamilies, groupProducts, isPartial, parseFilters, priceDate, pricePerProteinKg, promoSignal, scoreWord, sortFamilies, splitTitle, toQuery,
} from './catalogue.ts';

const product = (title, variants, score = 70) => ({
  brand: 'X', title, quality: score && { score, protein: { value: 80 } },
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
    ['Iso Whey Black', ['Chocolat', 'Goûts à voir en boutique']],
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
    product('Sold out', [['a', 1, 10, false]], 100), product('Cheap', [['a', 1, 40]], 60), product('Good', [['a', 1, 80]], 90),
    product('Unrated', [['a', 1, 20]], null),
  ]);
  assert.deepEqual(sortFamilies(families, 'price').map((f) => f.name), ['Unrated', 'Cheap', 'Good', 'Sold out']);
  assert.deepEqual(sortFamilies(families, 'score').map((f) => f.name), ['Good', 'Cheap', 'Unrated', 'Sold out']);
  assert.deepEqual(sortFamilies(families, 'value').map((f) => f.name), ['Cheap', 'Good', 'Unrated', 'Sold out']);
});

test('the default order is the price of protein, unknown rates after the others', () => {
  const rated = (title, price, rate, available) => {
    const page = product(title, [['a', 1, price, available]]);
    return { ...page, quality: rate && { score: 50, protein: { value: rate } } };
  };
  const families = groupProducts([
    rated('Cheap powder', 40, 50), rated('Rich', 60, 90), rated('Unrated', 10, null), rated('Sold out', 5, 90, false),
  ]);
  assert.deepEqual(sortFamilies(families, 'protein').map((f) => [f.name, f.priceRank]), [
    ['Rich', 1], ['Cheap powder', 2], ['Unrated', undefined], ['Sold out', undefined],
  ]);
  assert.deepEqual(families.map((f) => f.key), ['x-cheap-powder', 'x-rich', 'x-unrated', 'x-sold-out']);
});

test('filters survive a trip through the address', () => {
  for (const query of ['', '?tri=score&marque=BioTech+USA&q=caf%C3%A9&sans-edulcorant=1&proteines=80']) {
    assert.equal(toQuery(parseFilters(new URLSearchParams(query))), query);
  }
  assert.equal(parseFilters(new URLSearchParams('tri=nonsense')).sort, 'protein');
});

test('the search reads every word, accents and English flavours aside', () => {
  const families = groupProducts([
    product('100% Real Whey', [['Vanilla', 1, 40]]), product('Crème', [['Vanille', 1, 41]]), product('Hidden', [[null, 1, 42]]),
  ]);
  const search = (q) => {
    const { shown, unread } = filterFamilies(families, parseFilters(new URLSearchParams({ q })));
    return [shown.map((f) => f.name), unread];
  };
  assert.deepEqual(search('x real'), [['100% Real Whey'], 0]);
  assert.deepEqual(search('creme'), [['Crème'], 0]);
  assert.deepEqual(search('whey vanille'), [['100% Real Whey', 'Crème'], 1]);
  assert.deepEqual(search('whey'), [['100% Real Whey', 'Crème', 'Hidden'], 0]);
});

test('a price that missed a night is called old', () => {
  const offer = { product: { updated_at: '2026-12-28T05:00:00Z' } };
  assert.deepEqual(priceDate(offer, Date.parse('2026-12-29T07:00:00Z')), { label: '28/12', old: false });
  assert.deepEqual(priceDate(offer, Date.parse('2027-01-02T07:00:00Z')), { label: '28/12', old: true });
});

test('one score per recipe, ranked among the rated wheys only', () => {
  const families = groupProducts([
    product('A - 900 g', [['a', 0.9, 50]], 40), product('A - 2000 g', [['a', 2, 45]], 38),
    product('A - 900 g Baklava', [['a', 0.9, 50]], 25), product('B', [['b', 1, 40]], 84), product('C', [['c', 1, 30]], null),
  ]);
  assert.deepEqual(families.map((f) => [f.name, f.quality?.score, f.rank]), [['A', 38, 2], ['B', 84, 1], ['C', undefined, undefined]]);
  assert.equal(pricePerProteinKg(families[1].best, families[1].quality), 50);
  assert.equal(pricePerProteinKg(families[2].best, families[2].quality), undefined);
});

test('a score that leaves a criterion out says so', () => {
  assert.equal(isPartial({ points: { protein: [20, 40], composition: [30, 30], transparency: [6, 30] } }), false);
  assert.equal(isPartial({ points: { protein: [20, 40], composition: [10, 15], transparency: null } }), true);
  assert.deepEqual([80, 79, 50, 35, 34].map(scoreWord), ['Excellent', 'Très bon', 'Bon', 'Moyen', 'Faible']);
});

test('a promotion is judged on the 30 days before it', () => {
  // [number of days, price] in a row, from 1 January
  const history = (...runs) => runs.flatMap(([days, price]) => Array(days).fill(price))
    .map((price, i) => ({ day: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), price }));
  for (const [runs, crossedOut, expected] of [
    [[[40, 30]], null, undefined],
    [[[40, 30]], 30, undefined],
    [[[6, 30]], 40, { kind: 'unknown' }],
    [[[40, 30]], 40, { kind: 'never' }],
    [[[35, 40], [5, 30]], 40, { kind: 'real', lowest: 40 }],
    [[[10, 40], [5, 30]], 40, { kind: 'unknown' }],
    [[[10, 30], [5, 40], [5, 30]], 40, { kind: 'inflated', lowest: 30 }],
    [[[10, 30], [35, 40], [5, 30]], 40, { kind: 'real', lowest: 40 }],
    [[], 40, { kind: 'unknown' }],
  ]) assert.deepEqual(promoSignal(history(...runs), 30, crossedOut), expected, JSON.stringify([runs, crossedOut]));
});
