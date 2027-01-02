import type { PricePoint, Product, ProductVariant, Quality } from './supabase';

export interface Offer extends ProductVariant {
  flavorLabel: string;
  product: Product;
}

/** One whey, whatever the number of shop pages its formats and flavours are spread over. */
export interface Family {
  /** Also its address: /whey/[key] */
  key: string;
  brand: string;
  name: string;
  offers: Offer[];
  best: Offer;
  quality?: Quality;
  /** Among the rated wheys, 1 being the best. */
  rank?: number;
  /** Among the wheys in stock, 1 being the cheapest for its protein. */
  priceRank?: number;
}

export type SortKey = 'protein' | 'price' | 'score' | 'value';

// Bulk formats above this weight never set the displayed price (same rule as the scraper)
const MAX_REFERENCE_WEIGHT_KG = 4;

/** Some shops, like Prozis, are read without the flavours of each tub. */
export const FLAVOR_UNKNOWN = 'Goûts à voir en boutique';

const WEIGHT = /\d\s*k?g\b/i;

/** "Iso Whey Zero - 908 g Panettone" gives ["Iso Whey Zero", "Panettone"]. */
export function splitTitle(title: string): [string, string] {
  const [, name, extra] = title.match(/^(.+?)\s+-\s+[\d.,]+\s*k?g\b\s*(.*)$/i) ?? [title, title, ''];
  return [name.replace(/\s+poudre de protéine.*$/i, '').trim(), extra.trim()];
}

function flavorLabel(variant: ProductVariant, titleExtra: string): string {
  const flavor = (variant.flavor ?? '')
    .split(' / ')
    .filter((part) => !WEIGHT.test(part))
    .join(' / ');
  const label = flavor || titleExtra || FLAVOR_UNKNOWN;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** In stock first, then reference formats, then the lowest price per kg. */
function compareOffers(a: Offer, b: Offer): number {
  const bulk = (o: Offer) => Number((o.weight_kg ?? 0) > MAX_REFERENCE_WEIGHT_KG);
  return (
    Number(b.available) - Number(a.available) ||
    bulk(a) - bulk(b) ||
    (a.price_per_kg ?? Number.MAX_VALUE) - (b.price_per_kg ?? Number.MAX_VALUE)
  );
}

/** One recipe, one score: the middle one when its formats and flavours are on several pages. */
function familyQuality(offers: Offer[]): Quality | undefined {
  const pages = Array.from(new Set(offers.map((offer) => offer.product)));
  const rated = pages.flatMap((page) => page.quality ?? []).sort((a, b) => a.score - b.score);
  return rated[Math.floor((rated.length - 1) / 2)];
}

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const slug = (text: string) => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function groupProducts(products: Product[]): Family[] {
  const groups: Record<string, Family> = {};

  products.forEach((product) => {
    const [name, extra] = splitTitle(product.title);
    const key = `${product.brand}|${name}`.toLowerCase();
    const offers = (product.product_variants ?? []).map((variant) => ({
      ...variant,
      flavorLabel: flavorLabel(variant, extra),
      product,
    }));
    if (offers.length === 0) return;
    groups[key] = groups[key] ?? { key: slug(key), brand: product.brand, name, offers: [], best: offers[0] };
    groups[key].offers.push(...offers);
  });

  const families: Family[] = Object.values(groups).map((family) => {
    const offers = family.offers.sort(compareOffers);
    return { ...family, offers, best: offers[0], quality: familyQuality(offers) };
  });
  const scores = families.flatMap((family) => family.quality?.score ?? []);
  const prices = families.flatMap((family) => stockPrice(family) ?? []);
  return families.map((family) => {
    const price = stockPrice(family);
    return {
      ...family,
      rank: family.quality && 1 + scores.filter((score) => score > family.quality!.score).length,
      priceRank: price && 1 + prices.filter((other) => other < price).length,
    };
  });
}

/** Price of the protein of a whey that can be bought today. */
export const stockPrice = ({ best, quality }: Family) => (best.available ? pricePerProteinKg(best, quality) : undefined);

/** Sold-out wheys always come last, whatever the sort. */
export function sortFamilies(families: Family[], sort: SortKey): Family[] {
  return [...families].sort((a, b) => {
    const byPrice = compareOffers(a.best, b.best);
    if (sort === 'price' || a.best.available !== b.best.available) return byPrice;
    if (sort === 'protein') {
      const price = ({ best, quality }: Family) => pricePerProteinKg(best, quality) ?? Number.MAX_VALUE;
      return price(a) - price(b) || byPrice;
    }
    return rating(b, sort) - rating(a, sort) || byPrice;
  });
}

/** Quality points, for each euro per kilo when sorting by value. Unrated wheys come after the others. */
function rating({ quality, best }: Family, sort: SortKey): number {
  if (!quality || (sort === 'value' && !best.price_per_kg)) return -1;
  return sort === 'value' ? quality.score / best.price_per_kg! : quality.score;
}

/** Price of one kilo of protein, the only fair way to compare a 73 % powder with an 88 % one. */
export const pricePerProteinKg = (offer: Offer, quality?: Quality) =>
  offer.price_per_kg && quality ? offer.price_per_kg / (quality.protein.value / 100) : undefined;

export interface Filters {
  sort: SortKey;
  brand: string;
  query: string;
  noSweetener: boolean;
  highProtein: boolean;
}

const SORTS: SortKey[] = ['protein', 'price', 'score', 'value'];

export const parseFilters = (params: Pick<URLSearchParams, 'get'>): Filters => ({
  sort: SORTS.find((sort) => sort === params.get('tri')) ?? 'protein',
  brand: params.get('marque') ?? '',
  query: params.get('q') ?? '',
  noSweetener: params.get('sans-edulcorant') === '1',
  highProtein: params.get('proteines') === '80',
});

/** The address of a view, without its default values: "" or "?marque=ESN". */
export function toQuery(filters: Filters, extra: Record<string, string | undefined> = {}): string {
  const values = {
    tri: filters.sort === 'protein' ? '' : filters.sort,
    marque: filters.brand,
    q: filters.query.trim(),
    'sans-edulcorant': filters.noSweetener ? '1' : '',
    proteines: filters.highProtein ? '80' : '',
    ...extra,
  };
  const query = new URLSearchParams(Object.entries(values).flatMap(([name, value]) => (value ? [[name, value]] : [])));
  return query.size ? `?${query}` : '';
}

// Shops write their flavours in French or in English
const SAME_FLAVOR = [
  ['chocolat', 'chocolate'],
  ['vanille', 'vanilla'],
  ['fraise', 'strawberry'],
  ['framboise', 'raspberry'],
  ['myrtille', 'blueberry'],
  ['cerise', 'cherry'],
  ['banane', 'banana'],
  ['noisette', 'hazelnut'],
  ['cacahuete', 'peanut'],
  ['pistache', 'pistachio'],
  ['citron', 'lemon'],
  ['cafe', 'coffee'],
  ['cannelle', 'cinnamon'],
  ['peche', 'peach'],
  ['pomme', 'apple'],
  ['mangue', 'mango'],
  ['neutre', 'nature', 'neutral', 'natural', 'unflavoured', 'non aromatise'],
];

/** Every word must be found, in any order, whatever the accents. "whey" says nothing here. */
function matches(text: string, query: string): boolean {
  const target = plain(text);
  return plain(query)
    .split(/\s+/)
    .filter((word) => word && word !== 'whey')
    .every((word) => {
      const same = word.length < 4 ? [] : SAME_FLAVOR.filter((group) => group.some((name) => name.startsWith(word))).flat();
      return [word, ...same].some((form) => target.includes(form));
    });
}

const title = (family: Family) => `${family.brand} ${family.name}`;
const flavorsUnknown = (family: Family) => family.offers.some((offer) => offer.flavorLabel === FLAVOR_UNKNOWN);

/** unread counts the wheys that a search by flavour leaves out only because the shop hides their flavours. */
export function filterFamilies(families: Family[], filters: Filters): { shown: Family[]; unread: number } {
  const kept = families.filter(
    (family) =>
      (!filters.brand || family.brand === filters.brand) &&
      // Wheys whose label could not be read match neither filter
      (!filters.highProtein || (family.quality?.protein.value ?? 0) >= 80) &&
      (!filters.noSweetener || family.quality?.sweeteners?.length === 0)
  );
  const shown = kept.filter((family) =>
    matches([title(family), ...family.offers.map((offer) => offer.flavorLabel)].join(' '), filters.query)
  );
  const byName = families.some((family) => matches(title(family), filters.query));
  return {
    shown: sortFamilies(shown, filters.sort),
    unread: byName ? 0 : kept.filter((family) => !shown.includes(family) && flavorsUnknown(family)).length,
  };
}

/** What weighs on the score, in a few words. */
export function reason({ added }: Quality): string {
  if (added === null) return 'Ingrédients non lus';
  return added.length ? `Ajouts : ${added.join(', ')}` : 'Protéines : whey seule';
}

// Prices are read every night: beyond this, at least one night was missed
const FRESH_MS = 36 * 3_600_000;
const shortDate = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Paris' });

export function priceDate({ product }: Offer, now = Date.now()): { label: string; old: boolean } | undefined {
  if (!product.updated_at) return undefined;
  const read = new Date(product.updated_at);
  return { label: shortDate.format(read), old: now - read.getTime() > FRESH_MS };
}

/** Shopify resizes on demand, the other shops already send small pictures. */
export const thumbnail = (url: string, width: number) =>
  url.includes('cdn.shopify.com') ? `${url}${url.includes('?') ? '&' : '?'}width=${width}` : url;

export const scoreWord = (score: number) =>
  score >= 80 ? 'Excellent' : score >= 65 ? 'Très bon' : score >= 50 ? 'Bon' : score >= 35 ? 'Moyen' : 'Faible';

/** True when a criterion could not be read, so that the score covers less than the 100 points. */
export const isPartial = ({ points }: Quality) =>
  Object.values(points).reduce((total, criterion) => total + (criterion?.[1] ?? 0), 0) < 100;

export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

// A few of the 30 days may be missing, when a shop could not be read
const MIN_DAYS = 25;

export type PromoSignal =
  | { kind: 'unknown' }
  /** The shop never asked its crossed-out price since our first read. */
  | { kind: 'never' }
  /** lowest is the lowest price of the 30 days before the promotion, which the law makes the reference. */
  | { kind: 'inflated' | 'real'; lowest: number };

/** Is the crossed-out price a price the shop really asked? undefined without a promotion. */
export function promoSignal(history: PricePoint[], price: number, crossedOut?: number | null): PromoSignal | undefined {
  if (!crossedOut || crossedOut <= price) return undefined;

  // The promotion covers the last days in a row below the crossed-out price
  const lastFull = history.findLastIndex((point) => point.price >= crossedOut);
  if (lastFull < 0) return { kind: history.length >= MIN_DAYS ? 'never' : 'unknown' };

  const start = (history[lastFull + 1] ?? history[lastFull]).day;
  const before = history.slice(0, lastFull + 1).filter((point) => daysBetween(point.day, start) <= 30);
  if (before.length === 0) return { kind: 'unknown' };
  const lowest = Math.min(...before.map((point) => point.price));
  // One lower price is proof enough, but its absence needs the whole period
  if (lowest < crossedOut) return { kind: 'inflated', lowest };
  return before.length >= MIN_DAYS ? { kind: 'real', lowest } : { kind: 'unknown' };
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const formatPrice = (price: number) => euros.format(price);

export const formatWeight = (kg?: number | null) =>
  !kg ? 'Format non précisé' : kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toLocaleString('fr-FR')} kg`;

export const formatNumber = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
