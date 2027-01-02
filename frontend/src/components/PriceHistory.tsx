'use client';

import React, { useEffect, useState } from 'react';
import { CircleCheck, Clock, TriangleAlert } from 'lucide-react';
import { Offer, daysBetween, formatPrice, promoSignal } from '../lib/catalogue';
import type { PricePoint } from '../lib/supabase';

const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const formatDay = (day: string) => date.format(new Date(day));

const Note: React.FC<{ tone: 'good' | 'warning' | 'neutral'; title: string; detail: string }> = ({ tone, title, detail }) => {
  const Icon = { good: CircleCheck, warning: TriangleAlert, neutral: Clock }[tone];
  const color = { good: 'text-gray-100', warning: 'text-amber-400', neutral: 'text-gray-400' }[tone];
  return (
    <div className="mb-3 flex gap-2.5 rounded-lg border border-line px-3 py-2.5">
      <Icon className={`mt-0.5 w-4 h-4 flex-shrink-0 ${color}`} aria-hidden />
      <p className="text-sm text-gray-200">
        {title}
        <span className="block text-sm text-gray-400">{detail}</span>
      </p>
    </div>
  );
};

const PromoNote: React.FC<{ history: PricePoint[]; price: number; crossedOut?: number | null }> = ({ history, price, crossedOut }) => {
  const signal = promoSignal(history, price, crossedOut);
  if (!signal || !crossedOut) return null;

  const drop = (from: number) => `${Math.round(100 * (1 - price / from))} %`;
  switch (signal.kind) {
    case 'unknown':
      return <Note tone="neutral" title="Promo : trop tôt pour juger" detail="Il faut 30 jours de prix relevés avant une promo pour la vérifier." />;
    case 'never':
      return (
        <Note
          tone="warning"
          title="Prix barré jamais relevé"
          detail={`Depuis le ${formatDay(history[0].day)}, nous n'avons jamais vu ce produit à ${formatPrice(crossedOut)}.`}
        />
      );
    case 'inflated':
      return (
        <Note
          tone="warning"
          title={price < signal.lowest ? `Baisse réelle : ${drop(signal.lowest)}, et non ${drop(crossedOut)}` : 'Pas de vraie baisse'}
          detail={`Dans les 30 jours avant la promo, ce produit était déjà descendu à ${formatPrice(signal.lowest)}.`}
        />
      );
    case 'real':
      return (
        <Note
          tone="good"
          title={`Vraie baisse : ${drop(crossedOut)}`}
          detail={`Dans les 30 jours avant la promo, nous n'avons pas relevé de prix sous ${formatPrice(crossedOut)}.`}
        />
      );
  }
};

/** Round steps around the prices, over 10 % of the price at least: a few cents must not look like a crash. */
function priceTicks(prices: number[]): number[] {
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  const span = Math.max(max - min, max * 0.1);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((size) => span / size <= 3) ?? 100;
  const first = Math.floor(min / step);
  return Array.from({ length: Math.ceil(max / step) - first + 1 }, (_, i) => (first + i) * step);
}

const Chart: React.FC<{ history: PricePoint[]; crossedOut?: number }> = ({ history, crossedOut }) => {
  const [hovered, setHovered] = useState<number>();
  const [start, end] = [history[0].day, history[history.length - 1].day];
  const days = daysBetween(start, end);
  const ticks = priceTicks([...history.map((point) => point.price), ...(crossedOut ? [crossedOut] : [])]);
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const x = (day: string) => (100 * daysBetween(start, day)) / days;
  const y = (price: number) => (100 * (high - price)) / (high - low);

  // A price holds until the next read, hence steps and not slopes
  const path = history.map(({ day, price }, i) => (i ? `H${x(day)}V${y(price)}` : `M0 ${y(price)}`)).join('');
  const select = (day: number) => {
    const distance = (point: PricePoint) => Math.abs(daysBetween(start, point.day) - day);
    setHovered(history.reduce((best, point, i) => (distance(point) < distance(history[best]) ? i : best), 0));
  };
  const active = history[hovered ?? history.length - 1];

  return (
    <div className="pl-16 pr-2">
      <div
        className="relative mt-9 h-32"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          select((days * (event.clientX - box.left)) / box.width);
        }}
        onPointerLeave={() => setHovered(undefined)}
      >
        {ticks.map((tick) => (
          <div key={tick} className="absolute inset-x-0 border-t border-line/60" style={{ top: `${y(tick)}%` }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 whitespace-nowrap text-sm text-gray-400">{formatPrice(tick)}</span>
          </div>
        ))}
        {crossedOut && (
          <div className="absolute inset-x-0 border-t border-dashed border-gray-400" style={{ top: `${y(crossedOut)}%` }}>
            <span className="absolute bottom-1 left-0 whitespace-nowrap text-sm text-gray-300">Prix barré {formatPrice(crossedOut)}</span>
          </div>
        )}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <path d={path} fill="none" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-gray-100" />
        </svg>
        {hovered !== undefined && (
          <>
            <div className="absolute inset-y-0 border-l border-gray-400" style={{ left: `${x(active.day)}%` }} />
            <p
              className="absolute bottom-full mb-2 whitespace-nowrap rounded-md bg-raised px-2 py-1 text-sm text-gray-300"
              style={{ left: `${x(active.day)}%`, transform: `translateX(-${x(active.day)}%)` }}
            >
              <strong className="text-white">{formatPrice(active.price)}</strong> le {formatDay(active.day)}
            </p>
          </>
        )}
        <div
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gray-100 ring-2 ring-panel"
          style={{ left: `${x(active.day)}%`, top: `${y(active.price)}%` }}
        />
        {/* Invisible slider: arrow keys, touch and screen readers come with it */}
        <input
          type="range"
          min={0}
          max={days}
          value={daysBetween(start, active.day)}
          onChange={(event) => {
            // Over a day without a read, an arrow key must still reach the next one
            const day = Number(event.target.value);
            const current = daysBetween(start, active.day);
            const next = history.find((point) => daysBetween(start, point.day) > current);
            select(day === current + 1 && next ? daysBetween(start, next.day) : day);
          }}
          onBlur={() => setHovered(undefined)}
          aria-label="Prix jour par jour"
          aria-valuetext={`${formatPrice(active.price)} le ${formatDay(active.day)}`}
          className="peer absolute inset-0 h-full w-full cursor-crosshair touch-pan-y opacity-0"
        />
        <div className="pointer-events-none absolute -inset-1 rounded peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400" />
      </div>
      <p className="mt-2 flex justify-between text-sm text-gray-400">
        <span>{formatDay(start)}</span>
        <span>{formatDay(end)}</span>
      </p>
    </div>
  );
};

/** Price of one offer since our first read, and what it says of the shop's promotion. */
export const PriceHistory: React.FC<{ offer: Pick<Offer, 'url' | 'price' | 'compare_at_price'> }> = ({ offer }) => {
  const [history, setHistory] = useState<PricePoint[]>();
  const [failed, setFailed] = useState(false);
  const { url, price, compare_at_price: crossedOut } = offer;

  useEffect(() => {
    const request = new AbortController();
    setHistory(undefined);
    setFailed(false);
    fetch(`/api/history?url=${encodeURIComponent(url ?? '')}`, { signal: request.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then(({ data }) => setHistory(data))
      .catch(() => request.signal.aborted || setFailed(true));
    return () => request.abort();
  }, [url]);

  const changes = history?.filter((point, i) => i === 0 || point.price !== history[i - 1].price) ?? [];

  return (
    <section>
      <h2 className="mb-2 font-bold text-gray-100">Évolution du prix</h2>
      {failed && <p className="text-sm text-gray-400">Historique indisponible pour le moment.</p>}
      {!failed && !history && <p className="text-sm text-gray-400">Chargement…</p>}
      {history && <PromoNote history={history} price={price} crossedOut={crossedOut} />}
      {history?.length === 0 && <p className="text-sm text-gray-400">Aucun prix relevé pour le moment.</p>}
      {history && changes.length === 1 && (
        <p className="text-sm text-gray-400">
          {history.length === 1
            ? `Un seul relevé : ${formatPrice(history[0].price)} le ${formatDay(history[0].day)}.`
            : `Stable à ${formatPrice(history[0].price)} du ${formatDay(history[0].day)} au ${formatDay(history[history.length - 1].day)}.`}
        </p>
      )}
      {history && changes.length > 1 && (
        <>
          <Chart history={history} crossedOut={crossedOut && crossedOut > price ? crossedOut : undefined} />
          <details className="mt-2 text-sm text-gray-400">
            <summary className="cursor-pointer py-1 hover:text-white">Voir les changements de prix</summary>
            <ul className="mt-1 space-y-1">
              {[...changes].reverse().map((point) => (
                <li key={point.day} className="flex justify-between">
                  <span>{formatDay(point.day)}</span>
                  <span>{formatPrice(point.price)}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
};
