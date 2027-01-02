import React from 'react';
import Link from 'next/link';
import { Family, Filters, formatPrice, formatWeight, priceDate, pricePerProteinKg, reason, scoreWord, thumbnail, toQuery } from '../lib/catalogue';

interface ProductListProps {
  families: Family[];
  filters: Filters;
  /** The whey shown beside the list on a wide screen. */
  openKey?: string;
  /** False when that whey was not chosen, only shown first. */
  chosen: boolean;
}

const COLUMNS = 'xl:grid-cols-[1.5rem_4rem_minmax(0,1fr)_6.5rem_6rem_8rem] xl:gap-x-4 xl:px-8';

const Row: React.FC<{ family: Family; position: number; filters: Filters; open: boolean; chosen: boolean }> = ({
  family,
  position,
  filters,
  open,
  chosen,
}) => {
  const { best, quality } = family;
  const powder = filters.sort === 'price';
  const price = powder ? best.price_per_kg : pricePerProteinKg(best, quality);
  const date = priceDate(best);
  const why = quality && reason(quality);

  return (
    <li
      id={family.key}
      className={`relative grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 px-4 py-3 text-sm text-gray-400 hover:bg-panel xl:items-center ${COLUMNS} ${
        open ? 'xl:bg-panel xl:shadow-[inset_4px_0_0_#34d399]' : ''
      }`}
    >
      <span className="absolute left-4 top-3 z-[1] flex h-6 min-w-6 items-center justify-center rounded-br-lg rounded-tl-lg bg-canvas px-1 font-bold text-gray-100 xl:static xl:bg-transparent xl:text-base">
        {position}
      </span>
      {best.product.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbnail(best.product.image_url, 240)}
          alt=""
          loading="lazy"
          width={88}
          height={88}
          className={`row-span-4 h-[5.5rem] w-[5.5rem] rounded-lg bg-gray-100 object-contain p-1 xl:row-span-1 xl:h-16 xl:w-16 ${best.available ? '' : 'opacity-50 grayscale'}`}
        />
      ) : (
        <span className="row-span-4 h-[5.5rem] w-[5.5rem] rounded-lg bg-gray-100 xl:row-span-1 xl:h-16 xl:w-16" />
      )}

      <div>
        {/* The pseudo-element stretches the link over the whole row */}
        <Link
          href={`/whey/${family.key}${toQuery(filters)}`}
          prefetch={false}
          aria-current={open && chosen ? 'true' : undefined}
          className="block text-base font-semibold leading-snug text-gray-100 after:absolute after:inset-0"
        >
          {family.name}
        </Link>
        <p className="hidden xl:block">
          {family.brand}
          {why && <span className="text-gray-300"> · {why}</span>}
        </p>
      </div>

      <p className="xl:order-last xl:text-right">
        {price ? (
          <>
            <span className={`text-xl font-extrabold ${best.available ? 'text-gray-100' : ''}`}>{formatPrice(price)}</span>
            <span className="xl:hidden"> le kilo de {powder ? 'poudre' : 'protéines'}</span>
          </>
        ) : (
          <span className="text-gray-300">{best.price_per_kg ? 'Taux de protéines non trouvé' : 'Poids du paquet non précisé'}</span>
        )}
        {!best.available ? (
          <span className="block text-amber-400">En rupture de stock</span>
        ) : (
          date && <span className={`block ${date.old ? 'text-amber-400' : ''}`}>Prix du {date.label}</span>
        )}
      </p>

      <p className="xl:order-4">
        <span className="xl:hidden">{family.brand} · </span>
        <span className="xl:block xl:text-base xl:text-gray-100">{formatPrice(best.price)}</span>{' '}
        {best.weight_kg && (
          <>
            <span className="xl:hidden">les </span>
            {formatWeight(best.weight_kg)}
          </>
        )}
      </p>

      <p className="text-gray-300">
        {quality ? (
          <>
            <strong className="text-gray-100">
              {quality.score}/100 <span className="xl:block xl:font-normal xl:text-gray-400">{scoreWord(quality.score)}</span>
            </strong>
            <span className="xl:hidden"> · {why}</span>
          </>
        ) : (
          'Non noté'
        )}
      </p>
    </li>
  );
};

export const ProductList: React.FC<ProductListProps> = ({ families, filters, openKey, chosen }) => (
  <>
    <div aria-hidden className={`hidden border-b border-line py-2 text-sm text-gray-400 xl:grid ${COLUMNS}`}>
      <span className="col-start-3">Whey</span>
      <span>Note</span>
      <span>Paquet</span>
      <span className="text-right">{filters.sort === 'price' ? '€/kg de poudre' : '€/kg de protéines'}</span>
    </div>
    <ol className="divide-y divide-line border-b border-line">
      {families.map((family, index) => (
        <Row key={family.key} family={family} position={index + 1} filters={filters} open={family.key === openKey} chosen={chosen} />
      ))}
    </ol>
  </>
);
