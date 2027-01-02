'use client';

import React, { useLayoutEffect, useRef } from 'react';

// Outlives the page: opening another whey draws the list again
let saved = { view: '', top: 0 };

/** On a wide screen the list scrolls on its own, and stays in place when a whey is opened beside it. */
export const ListScroller: React.FC<{ view: string; className: string; children: React.ReactNode }> = ({ view, className, children }) => {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = box.current;
    if (!list || list.scrollHeight <= list.clientHeight) return; // one column: the page itself scrolls
    list.scrollTop = saved.view === view ? saved.top : 0;
    list.querySelector('li:has([aria-current])')?.scrollIntoView({ block: 'nearest' });
  }, [view]);

  return (
    <div ref={box} onScroll={(event) => (saved = { view, top: event.currentTarget.scrollTop })} className={className}>
      {children}
    </div>
  );
};
