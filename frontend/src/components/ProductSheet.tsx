'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { Family, formatPrice, formatScore, formatWeight } from '../lib/catalogue';

interface ProductSheetProps {
  family: Family;
  onClose: () => void;
}

export const ProductSheet: React.FC<ProductSheetProps> = ({ family, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [weight, setWeight] = useState(family.best.weight_kg);

  // Native modal: Escape, focus trap and focus return come with it
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const weights = Array.from(new Set(family.offers.map((offer) => offer.weight_kg))).sort(
    (a, b) => (a ?? 0) - (b ?? 0)
  );
  const offers = family.offers.filter((offer) => offer.weight_kg === weight);
  const best = offers[0]; // offers are sorted, in stock and cheapest first
  const inStock = offers.filter((offer) => offer.available);
  const soldOut = offers.filter((offer) => !offer.available);
  const { product } = best;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      aria-labelledby="sheet-title"
      className="w-full max-w-xl max-h-[90dvh] p-0 rounded-xl border border-line bg-panel text-gray-100 backdrop:bg-black/70 mb-0 sm:mb-auto max-sm:max-w-full max-sm:rounded-b-none overscroll-contain"
    >
      <div className="p-4 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          {product.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.image_url} alt="" className="w-14 h-14 object-contain rounded-lg bg-canvas p-1" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-400">{family.brand}</p>
            <h2 id="sheet-title" className="text-lg font-bold leading-snug text-white">{family.name}</h2>
          </div>
          <button
            onClick={() => dialog.current?.close()}
            aria-label="Fermer"
            className="-mr-2 -mt-2 p-3 rounded-lg text-gray-300 hover:bg-raised hover:text-white"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        <div className="flex items-end justify-between gap-4">
          <p>
            <span className={`block text-2xl font-bold ${best.available ? 'text-emerald-400' : 'text-gray-400'}`}>
              {best.price_per_kg ? `${formatPrice(best.price_per_kg)}/kg` : 'Prix/kg inconnu'}
            </span>
            <span className="text-sm text-gray-300">
              {formatWeight(best.weight_kg)} à {formatPrice(best.price)}
              {best.compare_at_price && best.compare_at_price > best.price && (
                <span className="text-gray-400">, prix barré par la boutique : {formatPrice(best.compare_at_price)}</span>
              )}
            </span>
          </p>
          <a
            href={best.url || product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-bold text-canvas"
          >
            Voir l&apos;offre
            <ExternalLink className="w-4 h-4" aria-hidden />
          </a>
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-gray-200 mb-2">Format</legend>
          <div className="flex flex-wrap gap-2">
            {weights.map((value) => {
              const available = family.offers.some((offer) => offer.weight_kg === value && offer.available);
              return (
                <button
                  key={value ?? 'none'}
                  onClick={() => setWeight(value)}
                  aria-pressed={value === weight}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    value === weight ? 'border-emerald-500 bg-raised text-white' : 'border-line text-gray-300 hover:bg-raised'
                  }`}
                >
                  {formatWeight(value)}
                  {!available && <span className="text-gray-400"> (rupture)</span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <section className="rounded-lg bg-canvas p-3">
          <h3 className="flex justify-between text-sm font-semibold text-gray-200 mb-2">
            <span>Score protéique</span>
            <span>{formatScore(product.protein_score)}</span>
          </h3>
          <dl className="text-sm space-y-1.5 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dt]:text-gray-400">
            <div>
              <dt>Taux de protéines</dt>
              <dd>{product.protein_percentage ? `${product.protein_percentage.toLocaleString('fr-FR')} %` : 'Non communiqué'}</dd>
            </div>
            <div>
              <dt>Aminogramme</dt>
              <dd>{product.has_aminogram ? 'Mentionné par la marque' : 'Non trouvé'}</dd>
            </div>
            <div>
              <dt>Leucine</dt>
              <dd>{product.leucine_per_100g ? `${product.leucine_per_100g.toLocaleString('fr-FR')} g pour 100 g` : 'Non communiqué'}</dd>
            </div>
          </dl>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-gray-200 mb-2">Goûts en stock ({inStock.length})</h3>
          {inStock.length === 0 && <p className="text-sm text-gray-400">Aucun goût en stock dans ce format.</p>}
          <ul className="divide-y divide-line">
            {inStock.map((offer) => (
              <li key={offer.id}>
                <a
                  href={offer.url || offer.product.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-4 py-2.5 text-sm text-gray-200 hover:text-emerald-400"
                >
                  <span>{offer.flavorLabel}</span>
                  <span className="whitespace-nowrap text-gray-400">{formatPrice(offer.price)}</span>
                </a>
              </li>
            ))}
          </ul>
          {soldOut.length > 0 && (
            <p className="mt-2 text-xs text-gray-400">
              En rupture : {soldOut.map((offer) => offer.flavorLabel).join(', ')}
            </p>
          )}
        </section>
      </div>
    </dialog>
  );
};
