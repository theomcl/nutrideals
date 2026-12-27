import type { Product, ProductVariant } from './supabase';

export interface Offer extends ProductVariant {
  flavorLabel: string;
  product: Product;
}

/** One whey, whatever the number of shop pages its formats and flavours are spread over. */
export interface Family {
  key: string;
  brand: string;
  name: string;
  offers: Offer[];
  best: Offer;
}

export type SortKey = 'price' | 'score';

// Bulk formats above this weight never set the displayed price (same rule as the scraper)
const MAX_REFERENCE_WEIGHT_KG = 4;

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
  const label = flavor || titleExtra || 'Goût unique';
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
    groups[key] = groups[key] ?? { key, brand: product.brand, name, offers: [], best: offers[0] };
    groups[key].offers.push(...offers);
  });

  return Object.values(groups).map((family) => {
    const offers = family.offers.sort(compareOffers);
    return { ...family, offers, best: offers[0] };
  });
}

/** Sold-out wheys always come last, whatever the sort. */
export function sortFamilies(families: Family[], sort: SortKey): Family[] {
  return [...families].sort((a, b) => {
    const byPrice = compareOffers(a.best, b.best);
    if (sort === 'price' || a.best.available !== b.best.available) return byPrice;
    return (b.best.product.protein_score ?? -1) - (a.best.product.protein_score ?? -1) || byPrice;
  });
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const formatPrice = (price: number) => euros.format(price);

export const formatWeight = (kg?: number | null) =>
  !kg ? 'Format non précisé' : kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toLocaleString('fr-FR')} kg`;

export const formatScore = (score?: number | null) =>
  score == null ? 'Non noté' : `${score.toLocaleString('fr-FR', { minimumFractionDigits: 1 })}/10`;
