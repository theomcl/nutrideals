'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { parseFilters, toQuery } from '../lib/catalogue';

export const SearchField: React.FC = () => {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const filters = parseFilters(useSearchParams());

  // The address can change without typing: Back button, or a link that removes the filters
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = filters.query;
  }, [filters.query]);

  return (
    <form action="/" role="search" onSubmit={(event) => event.preventDefault()} className="relative min-w-0 max-w-sm flex-1">
      <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden />
      <input
        ref={input}
        type="search"
        name="q"
        defaultValue={filters.query}
        onChange={(event) => {
          const url = `/${toQuery({ ...filters, query: event.target.value })}`;
          // One step back must leave the search, not undo one letter
          if (pathname === '/') router.replace(url);
          else router.push(url);
        }}
        aria-label="Chercher une whey, une marque ou un goût"
        placeholder="Whey, marque, goût"
        className="h-11 w-full rounded-lg border border-control bg-transparent pl-10 pr-3 text-base placeholder-gray-400"
      />
    </form>
  );
};
