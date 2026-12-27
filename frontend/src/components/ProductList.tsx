import React from 'react';
import { ExternalLink } from 'lucide-react';
import { Family, formatPrice, formatScore, formatWeight } from '../lib/catalogue';

interface ProductListProps {
  families: Family[];
  onSelect: (family: Family) => void;
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export const ProductList: React.FC<ProductListProps> = ({ families, onSelect }) => (
  <ul className="rounded-xl border border-line bg-panel divide-y divide-line">
    {families.map((family) => {
      const { best, offers } = family;
      const buyable = offers.filter((offer) => offer.available);
      const formats = new Set(buyable.map((offer) => offer.weight_kg)).size;
      const flavors = new Set(buyable.map((offer) => offer.flavorLabel)).size;

      return (
        <li
          key={family.key}
          className="relative grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3.5rem_1fr_5rem_8rem_auto] items-center gap-x-3 sm:gap-x-5 px-3 sm:px-5 py-3 hover:bg-raised transition-colors first:rounded-t-xl last:rounded-b-xl"
        >
          {best.product.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={best.product.image_url}
              alt=""
              loading="lazy"
              className={`w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-lg bg-canvas p-1 ${best.available ? '' : 'opacity-50 grayscale'}`}
            />
          ) : (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-canvas" />
          )}

          <div className="min-w-0">
            <p className="text-xs text-gray-400">{family.brand}</p>
            {/* The pseudo-element stretches the button over the whole row */}
            <button
              onClick={() => onSelect(family)}
              className="block text-left font-semibold leading-snug text-gray-100 after:absolute after:inset-0 after:rounded-xl focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-emerald-400"
            >
              {family.name}
            </button>
            <p className="text-xs text-gray-400">
              {best.available ? `${plural(formats, 'format')}, ${plural(flavors, 'goût')} en stock` : 'En rupture de stock'}
              <span className="block sm:hidden">Score {formatScore(best.product.protein_score)}</span>
            </p>
          </div>

          <p className="hidden sm:block text-center text-sm text-gray-300">
            {formatScore(best.product.protein_score)}
            <span className="block text-xs text-gray-400">Score</span>
          </p>

          <p className="text-right whitespace-nowrap">
            <span className={`block text-base sm:text-lg font-bold ${best.available ? 'text-emerald-400' : 'text-gray-400'}`}>
              {best.price_per_kg ? `${formatPrice(best.price_per_kg)}/kg` : 'Prix/kg inconnu'}
            </span>
            <span className="block text-xs text-gray-400">
              {formatWeight(best.weight_kg)} à {formatPrice(best.price)}
            </span>
          </p>

          <a
            href={best.url || best.product.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Voir l'offre ${family.name} (nouvel onglet)`}
            className="relative hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-gray-200 hover:border-emerald-500 hover:text-white transition-colors"
          >
            Voir l&apos;offre
            <ExternalLink className="w-3.5 h-3.5" aria-hidden />
          </a>
        </li>
      );
    })}
  </ul>
);
