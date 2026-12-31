import { useEffect, useState } from 'preact/hooks';

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const still = typeof matchMedia === 'undefined' ? { matches: true } : matchMedia('(prefers-reduced-motion: reduce)');

/** Makes a change to the page and glides from the old look to the new one, where the browser can. */
export function smoothly(change: () => void, settle: () => void = () => {}, animate = true) {
  // Preact draws just after the change, so the new look is taken one turn later.
  const drawn = () => new Promise<void>((done) => setTimeout(() => { settle(); done(); }));
  if (!animate || still.matches || !document.startViewTransition || document.visibilityState !== 'visible') { change(); void drawn(); return; }
  const t = document.startViewTransition(() => { change(); return drawn(); });
  // A quick second click cuts the first glide short. That is fine and not an error.
  t.ready.catch(() => {});
  t.finished.catch(() => {});
}

/** The photo that travels between a card and its recipe page. */
let marked: HTMLElement | undefined;
function mark(photo?: HTMLElement | null) {
  marked?.style.removeProperty('view-transition-name');
  marked = photo ?? undefined;
  marked?.style.setProperty('view-transition-name', 'dish');
}
const isRecipe = (path: string) => path.startsWith('/recipe/');
function cardPhoto(path: string) {
  const photo = [...document.querySelectorAll('a')].find((a) => a.pathname === path && a.querySelector('.photo'))?.querySelector<HTMLElement>('.photo');
  const box = photo?.getBoundingClientRect();
  return box && box.bottom > 0 && box.top < innerHeight ? photo : null;
}

/** Where each visited page was scrolled to, so going back returns to the same spot. */
const spots = new Map<unknown, number>();
let here = { key: 0, path: '' };

export function navigate(to: string, replace = false, photo?: HTMLElement | null) {
  if (replace && to.split('?')[0] === here.path) { history.replaceState({ key: here.key }, '', to); tell(); return; }
  spots.set(here.key, scrollY);
  here = { key: replace ? here.key : Date.now(), path: to.split('?')[0]! };
  mark(isRecipe(here.path) ? photo : null);
  history[replace ? 'replaceState' : 'pushState']({ key: here.key }, '', to);
  smoothly(tell, () => window.scrollTo(0, 0));
}

export function useLocation() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return { path: location.pathname, query: new URLSearchParams(location.search) };
}

/** Plain links stay plain links; clicks on our own addresses are handled here. */
export function startRouter() {
  history.scrollRestoration = 'manual';
  here = { key: (history.state as { key?: number } | null)?.key ?? Date.now(), path: location.pathname };
  history.replaceState({ key: here.key }, '');
  window.addEventListener('popstate', (e) => {
    const from = here.path;
    spots.set(here.key, scrollY);
    here = { key: (e.state as { key?: number } | null)?.key ?? 0, path: location.pathname };
    mark(isRecipe(here.path) ? cardPhoto(here.path) : null);
    // Phones that slide the page themselves on a back swipe don't get a second animation on top.
    smoothly(tell, () => { window.scrollTo(0, spots.get(here.key) ?? 0); if (isRecipe(from)) mark(cardPhoto(from)); }, !e.hasUAVisualTransition);
  });
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.origin !== location.origin || a.hash) return;
    e.preventDefault();
    if (a.href !== location.href) navigate(a.pathname + a.search, false, a.querySelector<HTMLElement>('.photo'));
  });
}
