import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SortKey, filterFamilies, groupProducts, parseFilters, toQuery } from '../lib/catalogue';
import { readProducts } from '../lib/products';
import { FilterBar } from './FilterBar';
import { ListScroller } from './ListScroller';
import { ProductDetail } from './ProductDetail';
import { ProductList } from './ProductList';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TITLES: Record<SortKey, string> = {
  protein: 'Les whey les moins chères pour leurs protéines',
  price: 'Les whey les moins chères au kilo de poudre',
  score: 'Les whey les mieux notées',
  value: 'Les whey les mieux notées pour leur prix',
};

const Footer: React.FC<{ className?: string }> = ({ className = '' }) => (
  <footer className={`px-4 py-4 text-sm text-gray-400 xl:px-8 ${className}`}>
    <p>Prix calculés sur les formats en stock jusqu&apos;à 4 kg, hors livraison.</p>
    <p className="flex flex-wrap gap-x-4">
      <Link href="/notation" className="flex min-h-11 items-center underline hover:text-white">Comment on note la qualité</Link>
      <Link href="/mentions-legales" className="flex min-h-11 items-center underline hover:text-white">Mentions légales</Link>
    </p>
  </footer>
);

/** The list and one whey: side by side on a wide screen, one page each on a phone. */
export async function Catalogue({ searchParams, slug }: { searchParams: SearchParams; slug?: string }) {
  const entries = Object.entries(await searchParams).flatMap(([name, value]) => (value ? [[name, [value].flat()[0]]] : []));
  const params = new URLSearchParams(entries);
  const filters = parseFilters(params);
  const families = groupProducts(await readProducts());
  const { shown, unread } = filterFamilies(families, filters);

  const open = slug ? families.find((family) => family.key === slug) : shown[0];
  if (slug && !open) notFound();

  const brands = Array.from(new Set(families.map((family) => family.brand))).sort();
  const ListTitle = slug ? 'h2' : 'h1';

  return (
    <main
      id="contenu"
      className="mx-auto max-w-3xl xl:grid xl:h-[calc(100dvh-4rem-1px)] xl:max-w-7xl xl:grid-cols-[minmax(0,1fr)_27.5rem] xl:border-x xl:border-line"
    >
      <ListScroller view={toQuery(filters)} className={`xl:block xl:overflow-y-auto ${slug ? 'hidden' : ''}`}>
        <div className="space-y-3 border-b border-line px-4 pb-2 pt-4 xl:px-8">
          <div>
            <ListTitle className="text-xl font-extrabold leading-7 xl:text-[1.75rem] xl:leading-9">{TITLES[filters.sort]}</ListTitle>
            <p className="mt-1 text-sm text-gray-400 xl:text-base" role="status">
              {shown.length < families.length ? `${shown.length} whey sur ${families.length}` : `${families.length} whey`}, {brands.length} marques.
              Personne ne paie pour être devant.
            </p>
          </div>
          <FilterBar filters={filters} brands={brands} />
        </div>

        {shown.length > 0 ? (
          <ProductList families={shown} filters={filters} openKey={open?.key} chosen={Boolean(slug)} />
        ) : (
          <div className="px-4 py-12 text-center">
            <p>Aucune whey ne correspond à cette recherche et à ces filtres.</p>
            <Link href="/" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-control px-4 hover:bg-raised">
              Tout effacer
            </Link>
          </div>
        )}
        {unread > 0 && (
          <p className="px-4 pt-4 text-sm text-gray-300 xl:px-8">
            {unread} autres whey n&apos;apparaissent pas ici : leurs goûts ne sont pas relevés, ils sont à voir en boutique.
          </p>
        )}
        <Footer />
      </ListScroller>

      {open && (
        <div className={`xl:block xl:overflow-y-auto xl:border-l xl:border-line ${slug ? '' : 'hidden'}`}>
          <ProductDetail
            family={open}
            families={families}
            filters={filters}
            format={params.get('format') ?? undefined}
            flavor={params.get('gout') ?? undefined}
            main={Boolean(slug)}
          />
          <Footer className="xl:hidden" />
        </div>
      )}
    </main>
  );
}
