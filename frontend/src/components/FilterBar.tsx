'use client';

import React, { startTransition, useOptimistic } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { Filters, SortKey, toQuery } from '../lib/catalogue';

const chip = (on: boolean) =>
  `h-11 flex-shrink-0 rounded-lg border px-3 text-sm font-semibold transition-colors motion-reduce:transition-none ${
    on ? 'border-emerald-400 bg-emerald-400 text-canvas' : 'border-control bg-canvas hover:bg-raised'
  }`;

const Choice: React.FC<{
  label: string;
  on: boolean;
  value: string;
  options: [value: string, text: string][];
  onChange: (value: string) => void;
}> = ({ label, on, value, options, onChange }) => (
  <span className="relative flex-shrink-0">
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${chip(on)} appearance-none pr-9`}
    >
      {options.map(([option, text]) => (
        <option key={option} value={option} className="bg-panel text-gray-100">
          {text}
        </option>
      ))}
    </select>
    <ChevronDown className={`pointer-events-none absolute right-3 top-3.5 h-4 w-4 ${on ? 'text-canvas' : ''}`} aria-hidden />
  </span>
);

const SORT_NAMES: [SortKey, string][] = [
  ['protein', 'Moins chères'],
  ['score', 'Mieux notées'],
  ['value', 'Qualité / prix'],
  ['price', 'Prix de la poudre'],
];

export const FilterBar: React.FC<{ filters: Filters; brands: string[] }> = ({ filters, brands }) => {
  const router = useRouter();
  // The button answers at once, the list follows
  const [shown, show] = useOptimistic(filters);
  const change = (patch: Partial<Filters>) =>
    startTransition(() => {
      const next = { ...shown, ...patch };
      show(next);
      router.replace(`/${toQuery(next)}`, { scroll: false });
    });

  return (
    // One line on mobile, swipe to see the last ones
    <div role="group" aria-label="Trier et filtrer" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:flex-wrap xl:-mx-8 xl:px-8">
      <Choice label="Trier par" on value={shown.sort} options={SORT_NAMES} onChange={(sort) => change({ sort: sort as SortKey })} />
      <button aria-pressed={shown.noSweetener} onClick={() => change({ noSweetener: !shown.noSweetener })} className={chip(shown.noSweetener)}>
        Sans édulcorant
      </button>
      <Choice
        label="Marque"
        on={Boolean(shown.brand)}
        value={shown.brand}
        options={[['', 'Marque'], ...brands.map((brand): [string, string] => [brand, brand])]}
        onChange={(brand) => change({ brand })}
      />
      <button aria-pressed={shown.highProtein} onClick={() => change({ highProtein: !shown.highProtein })} className={chip(shown.highProtein)}>
        80 % de protéines et plus
      </button>
    </div>
  );
};
