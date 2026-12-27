import React from 'react';
import { Dumbbell } from 'lucide-react';

export const Header: React.FC = () => (
  <header className="border-b border-line bg-panel">
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
      <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center flex-shrink-0">
        <Dumbbell className="w-5 h-5 text-canvas" aria-hidden />
      </div>
      <div>
        <h1 className="text-lg font-bold leading-tight text-white">NutriDeals</h1>
        <p className="text-xs text-gray-400">Comparateur de whey, prix relevés chaque jour</p>
      </div>
    </div>
  </header>
);
