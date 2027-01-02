import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ExternalLink } from 'lucide-react';
import {
  FLAVOR_UNKNOWN, Family, Filters, formatNumber, formatPrice, formatWeight, priceDate, pricePerProteinKg, reason, stockPrice, thumbnail, toQuery,
} from '../lib/catalogue';
import { PriceHistory } from './PriceHistory';
import { QualitySection } from './QualitySection';
import { ShareButton } from './ShareButton';

interface ProductDetailProps {
  family: Family;
  families: Family[];
  filters: Filters;
  format?: string;
  flavor?: string;
  /** False beside the list of the home page, which already has its main title. */
  main: boolean;
}

const option = (on: boolean) =>
  `rounded-lg border px-3 text-sm transition-colors motion-reduce:transition-none ${
    on ? 'border-emerald-400 outline outline-1 outline-emerald-400' : 'border-control hover:bg-raised'
  }`;

export const ProductDetail: React.FC<ProductDetailProps> = ({ family, families, filters, format, flavor, main }) => {
  const { quality, priceRank } = family;
  const weights = Array.from(new Set(family.offers.map((offer) => offer.weight_kg))).sort((a, b) => (b ?? 0) - (a ?? 0));
  const weight = weights.find((value) => String(value) === format) ?? family.best.weight_kg;

  // Offers are sorted, in stock and cheapest first
  const offers = family.offers.filter((offer) => offer.weight_kg === weight);
  const inStock = offers.filter((offer) => offer.available);
  const soldOut = offers.filter((offer) => !offer.available && offer.flavorLabel !== FLAVOR_UNKNOWN);
  const offer = inStock.find(({ flavorLabel }) => flavorLabel === flavor) ?? offers[0];
  const flavorsKnown = offers.every(({ flavorLabel }) => flavorLabel !== FLAVOR_UNKNOWN);
  const onePrice = new Set(inStock.map(({ price }) => price)).size < 2;

  const price = pricePerProteinKg(offer, quality);
  const ranked = families.filter((other) => other.priceRank).length;
  const cheapest = Math.min(...families.flatMap((other) => stockPrice(other) ?? []));
  const gap = price && price > cheapest ? `${formatNumber(100 * (price / cheapest - 1))} % de plus que la moins chère` : '';
  const rank = offer === family.best && priceRank ? `${priceRank === 1 ? '1er' : `${priceRank}e`} prix sur ${ranked}` : '';
  const date = priceDate(offer);
  const Title = main ? 'h1' : 'h2';
  const link = (extra: Record<string, string | undefined>) => `/whey/${family.key}${toQuery(filters, extra)}`;

  return (
    <article>
      <div className="border-b border-line px-2 xl:hidden">
        <Link href={`/${toQuery(filters)}#${family.key}`} className="inline-flex min-h-11 items-center gap-1 pr-3">
          <ChevronLeft className="h-5 w-5" aria-hidden />
          Liste
        </Link>
      </div>

      <div className="flex items-center gap-4 p-4">
        {offer.product.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail(offer.product.image_url, 400)}
            alt=""
            width={128}
            height={128}
            className={`h-32 w-32 flex-shrink-0 rounded-2xl bg-gray-100 object-contain p-1 ${offer.available ? '' : 'opacity-50 grayscale'}`}
          />
        )}
        <div className="min-w-0">
          <p className="text-sm text-gray-400">{family.brand}</p>
          <Title className="text-xl font-extrabold leading-tight sm:text-[1.75rem]">{family.name}</Title>
          {quality && (
            <p className="mt-2 text-sm text-gray-300">
              {formatNumber(quality.protein.value)} % de protéines
              <br />
              {reason(quality)}
            </p>
          )}
        </div>
      </div>

      <div className="px-4 pb-4 text-sm">
        <p>
          {price ? (
            <>
              <span className="text-[1.75rem] font-extrabold leading-9">{formatPrice(price)}</span>
              <span className="text-gray-400"> le kilo de protéines</span>
            </>
          ) : (
            <>
              <span className="text-[1.75rem] font-extrabold leading-9">{formatPrice(offer.price)}</span>
              <span className="block text-gray-300">
                Prix du kilo de protéines inconnu : {offer.weight_kg ? 'nous n\'avons pas trouvé leur taux' : 'la boutique ne précise pas le poids du paquet'}.
              </span>
            </>
          )}
        </p>
        {(rank || gap) && <p className="text-gray-300">{[rank, gap].filter(Boolean).join(' : ')}</p>}
        <p className="mt-1 text-gray-400">
          {price ? `${formatPrice(offer.price)} les ` : 'Paquet'}
          {offer.weight_kg ? `${price ? '' : ' de '}${formatWeight(offer.weight_kg)}` : ''}
          {flavorsKnown && `, goût ${offer.flavorLabel}`}, hors livraison
          {offer.compare_at_price && offer.compare_at_price > offer.price && (
            <span className="block">Prix barré par la boutique : {formatPrice(offer.compare_at_price)}</span>
          )}
          {date && (
            <span className={`block ${date.old ? 'text-amber-400' : ''}`}>
              Prix du {date.label}
              {date.old && ', à vérifier en boutique'}
            </span>
          )}
        </p>
        <a
          href={offer.url || offer.product.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-3 flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-bold transition-colors motion-reduce:transition-none ${
            offer.available ? 'bg-emerald-400 text-canvas hover:bg-emerald-300' : 'border border-control hover:bg-raised'
          }`}
        >
          {offer.available ? `Voir l'offre chez ${family.brand}` : `En rupture, voir chez ${family.brand}`}
          <ExternalLink className="h-4 w-4" aria-hidden />
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
        <div className="mt-1 flex items-center justify-center">
          <ShareButton title={`${family.name}, ${family.brand}`} />
        </div>
      </div>

      <QualitySection family={family} ratedCount={families.filter((other) => other.quality).length} />

      <div className="space-y-6 p-4">
        <section>
          <h2 className="mb-2 font-bold">Format</h2>
          <ul className="grid grid-cols-2 gap-2">
            {weights.map((value) => {
              const best = family.offers.find((other) => other.weight_kg === value)!;
              const proteinPrice = pricePerProteinKg(best, quality);
              return (
                <li key={value ?? 'none'}>
                  <Link
                    href={link({ format: value ? String(value) : undefined })}
                    replace
                    scroll={false}
                    prefetch={false}
                    aria-current={value === weight ? 'true' : undefined}
                    className={`block h-full py-2.5 ${option(value === weight)}`}
                  >
                    <strong className="block text-base">
                      {value ? `${formatWeight(value)} · ` : ''}
                      {formatPrice(best.price)}
                    </strong>
                    <span className="text-gray-400">
                      {!best.available ? 'En rupture' : proteinPrice ? `${formatPrice(proteinPrice)}/kg de prot.` : 'En stock'}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2 className="mb-2 font-bold">Goût</h2>
          {inStock.length === 0 ? (
            <p className="text-sm text-gray-400">Ce format est en rupture de stock.</p>
          ) : !flavorsKnown ? (
            <p className="text-sm text-gray-400">Nous ne relevons pas les goûts de cette marque : ils sont à voir en boutique.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {inStock.map((other) => (
                <li key={other.id}>
                  <Link
                    href={link({ format: weight ? String(weight) : undefined, gout: other.flavorLabel })}
                    replace
                    scroll={false}
                    prefetch={false}
                    aria-current={other === offer ? 'true' : undefined}
                    className={`flex min-h-11 items-center ${option(other === offer)}`}
                  >
                    {other.flavorLabel}
                    {!onePrice && <span className="ml-2 text-gray-400">{formatPrice(other.price)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {inStock.length > 0 && soldOut.length > 0 && (
            <p className="mt-2 text-sm text-gray-400">En rupture : {soldOut.map(({ flavorLabel }) => flavorLabel).join(', ')}</p>
          )}
        </section>

        {offer.url && <PriceHistory offer={{ url: offer.url, price: offer.price, compare_at_price: offer.compare_at_price }} />}
      </div>
    </article>
  );
};
