'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { supabase, Product } from '../lib/supabase';
import { Header } from '../components/Header';
import { ProductList } from '../components/ProductList';
import { ProductSheet } from '../components/ProductSheet';
import { Family, SortKey, groupProducts, sortFamilies } from '../lib/catalogue';

const FilterButton: React.FC<{ pressed: boolean; onClick: () => void; children: React.ReactNode }> = ({
  pressed,
  onClick,
  children,
}) => (
  <button
    onClick={onClick}
    aria-pressed={pressed}
    className={`flex-shrink-0 rounded-lg border px-3 py-2 text-sm transition-colors ${
      pressed ? 'border-emerald-500 bg-raised text-white' : 'border-line text-gray-300 hover:bg-raised'
    }`}
  >
    {children}
  </button>
);

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('Tous');
  const [sort, setSort] = useState<SortKey>('price');
  const [highProtein, setHighProtein] = useState<boolean>(false);
  const [noSweetener, setNoSweetener] = useState<boolean>(false);
  const [selected, setSelected] = useState<Family | null>(null);

  // Fetch data from Supabase with API fallback
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        // Attempt 1: Fetch via Supabase JS Client
        const { data: supaData, error } = await supabase
          .from('products')
          .select('*, product_variants(*)')
          .eq('category', 'whey')
          .order('min_price_per_kg', { ascending: true, nullsFirst: false });

        if (!error && supaData && supaData.length > 0) {
          setProducts(supaData as Product[]);
          setIsLoading(false);
          return;
        }

        // Attempt 2: Fallback to Next.js API Route (direct DB connection)
        const res = await fetch('/api/products');
        const json = await res.json();

        if (json.success && json.data) {
          setProducts(json.data as Product[]);
        }
      } catch (err) {
        console.error('Error loading NutriDeals products:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  // Only brands that have products, so that no filter leads to an empty table
  const brands = useMemo(
    () => ['Tous', ...Array.from(new Set(products.map((p) => p.brand))).sort()],
    [products]
  );

  const families = useMemo(() => groupProducts(products), [products]);

  const visibleFamilies = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matches = families.filter(
      (family) =>
        (selectedBrand === 'Tous' || family.brand === selectedBrand) &&
        (!highProtein || (family.quality?.protein.value ?? 0) >= 80) &&
        (!noSweetener || family.quality?.sweeteners?.length === 0) &&
        [family.brand, family.name, ...family.offers.map((offer) => offer.flavorLabel)].some((text) =>
          text.toLowerCase().includes(query)
        )
    );
    return sortFamilies(matches, sort);
  }, [families, selectedBrand, highProtein, noSweetener, searchQuery, sort]);

  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-3 sm:space-y-4">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Rechercher une whey, une marque ou un goût"
              placeholder="Whey, marque ou goût"
              className="w-full pl-9 pr-3 py-2.5 bg-panel border border-line rounded-lg text-base sm:text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Trier par"
            className="bg-panel border border-line rounded-lg px-3 py-2.5 text-base sm:text-sm text-gray-100 focus:outline-none focus:border-emerald-500"
          >
            <option value="price">Prix au kilo</option>
            <option value="score">Qualité</option>
            <option value="value">Qualité / prix</option>
          </select>
        </div>

        {/* One line on mobile, swipe to see the other brands */}
        <div className="flex gap-2 overflow-x-auto sm:flex-wrap" role="group" aria-label="Filtrer par marque">
          {brands.map((brand) => (
            <FilterButton key={brand} pressed={selectedBrand === brand} onClick={() => setSelectedBrand(brand)}>
              {brand}
            </FilterButton>
          ))}
        </div>

        {/* Wheys whose label could not be read match neither filter */}
        <div className="flex gap-2 overflow-x-auto sm:flex-wrap" role="group" aria-label="Filtrer par composition">
          <FilterButton pressed={highProtein} onClick={() => setHighProtein(!highProtein)}>
            80 % de protéines et plus
          </FilterButton>
          <FilterButton pressed={noSweetener} onClick={() => setNoSweetener(!noSweetener)}>
            Sans édulcorant
          </FilterButton>
        </div>

        {isLoading ? (
          <ul className="rounded-xl border border-line bg-panel divide-y divide-line animate-pulse" aria-label="Chargement">
            {Array.from({ length: 6 }).map((_, idx) => (
              <li key={idx} className="h-20" />
            ))}
          </ul>
        ) : visibleFamilies.length === 0 ? (
          <p className="rounded-xl border border-line bg-panel py-12 px-4 text-center text-sm text-gray-300">
            {products.length === 0
              ? 'Le catalogue est indisponible pour le moment. Réessayez dans quelques minutes.'
              : 'Aucune whey ne correspond à cette recherche et à ces filtres.'}
          </p>
        ) : (
          <ProductList families={visibleFamilies} onSelect={setSelected} />
        )}
      </main>

      {selected && (
        <ProductSheet
          key={selected.key}
          family={selected}
          ratedCount={families.filter((family) => family.quality).length}
          onClose={() => setSelected(null)}
        />
      )}

      <footer className="border-t border-line py-5 px-4 text-center text-xs text-gray-400">
        NutriDeals © 2026. Prix au kilo calculé sur les formats en stock jusqu&apos;à 4 kg.{' '}
        <Link href="/notation" className="underline hover:text-white">Comment on note la qualité</Link>
      </footer>
    </div>
  );
}
