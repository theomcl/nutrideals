import React, { Suspense } from 'react';
import Link from 'next/link';
import { SearchField } from './SearchField';

export const Header: React.FC = () => (
  <header className="border-b border-line">
    <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 xl:px-8">
      <Link href="/" className="flex min-h-11 items-center text-xl font-extrabold tracking-tight">
        NutriDeals
      </Link>
      {/* Reads the address, which the pages built in advance do not know */}
      <Suspense>
        <SearchField />
      </Suspense>
      <Link href="/notation" className="hidden min-h-11 items-center hover:underline md:flex">
        Comment on note
      </Link>
    </div>
  </header>
);
