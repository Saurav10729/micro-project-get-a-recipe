import { useEffect, useState } from 'preact/hooks';
import type { Recipe, Step } from './types.ts';

type Load<T> = { status: 'loading' } | { status: 'failed'; retry: () => void } | { status: 'ready'; data: T };

/** A file fetched once and shared. A failed fetch can be tried again. */
function resource<T>(url: string) {
  let now: Load<T> = { status: 'loading' };
  let started = false;
  const listeners = new Set<() => void>();
  const set = (l: Load<T>) => { now = l; listeners.forEach((f) => f()); };
  const start = () => {
    if (started) return;
    started = true;
    fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; })
      .then((data) => set({ status: 'ready', data }))
      .catch(() => set({ status: 'failed', retry: () => { started = false; set({ status: 'loading' }); start(); } }));
  };
  const use = (): Load<T> => {
    const [, redraw] = useState(0);
    useEffect(() => {
      const l = () => redraw((n) => n + 1);
      listeners.add(l);
      start();
      l();
      return () => { listeners.delete(l); };
    }, []);
    return now;
  };
  return { start, use };
}

const catalog = resource<Recipe[]>('/data/catalog.json');
const steps = resource<Record<string, Step[]>>('/data/steps.json');

export const useCatalog = catalog.use;
export const useSteps = steps.use;
export const preload = () => { catalog.start(); (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 800)))(() => steps.start()); };

/** Card-size photo. TheMealDB offers smaller copies of its own images. */
export const smallImage = (url: string) => (url.startsWith('https://www.themealdb.com/images/media/meals/') ? `${url}/medium` : url);

const BLOCKS = ['tomato', 'lemon', 'basil', 'blush', 'mint'] as const;
const BLOCK: Record<string, (typeof BLOCKS)[number]> = {
  Beef: 'tomato', Lamb: 'blush', Goat: 'blush', Pork: 'blush', Chicken: 'lemon', Pasta: 'lemon', Breakfast: 'lemon', Side: 'lemon',
  Vegetarian: 'basil', Vegan: 'basil', Seafood: 'mint', Starter: 'mint', Dessert: 'blush', Miscellaneous: 'tomato',
};
export const blockOf = (r: { category: string }) => BLOCK[r.category] ?? 'lemon';
