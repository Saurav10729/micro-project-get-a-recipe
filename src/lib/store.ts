import { useEffect, useState } from 'preact/hooks';
import { isStaple, keyOf } from './match.ts';
import { mergeList, type Entry } from './shopping.ts';
import type { Recipe } from './types.ts';

export interface State {
  v: 1;
  pantry: string[];
  staples: boolean;
  saved: string[];
  imported: Recipe[];
  /** Recipe ids per day, Monday first. */
  week: string[][];
  list: Entry[];
  /** Keys of shopping lines already in the basket. */
  ticked: string[];
}

const KEY = 'get-a-recipe';
const empty = (): State => ({ v: 1, pantry: [], staples: true, saved: [], imported: [], week: Array.from({ length: 7 }, () => []), list: [], ticked: [] });

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/** Reads saved data, keeping every part that is usable and dropping the rest. */
export function parseState(json: string | null): State {
  const s = empty();
  let d: unknown;
  try { d = JSON.parse(json ?? 'null'); } catch { return s; }
  if (!isObject(d)) return s;
  s.pantry = strings(d.pantry);
  s.saved = strings(d.saved);
  s.ticked = strings(d.ticked);
  s.staples = d.staples !== false;
  if (Array.isArray(d.week)) s.week = s.week.map((_, i) => strings((d.week as unknown[])[i]));
  if (Array.isArray(d.list)) s.list = d.list.filter((e): e is Entry => isObject(e) && ['source', 'label', 'name', 'measure'].every((k) => typeof e[k] === 'string'));
  if (Array.isArray(d.imported)) s.imported = d.imported.filter((r): r is Recipe => isObject(r) && typeof r.id === 'string' && typeof r.name === 'string' && Array.isArray(r.ingredients) && Array.isArray(r.steps));
  return s;
}

function read(): string | null { try { return localStorage.getItem(KEY); } catch { return null; } }

let state = typeof localStorage === 'undefined' ? empty() : parseState(read());
let failed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export const getState = () => state;
/** True when the browser refused to store something, for example in a locked-down private window. */
export const saveFailed = () => failed;

export function update(change: (s: State) => Partial<State>) {
  state = { ...state, ...change(state) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); failed = false; } catch { failed = true; }
  tell();
}

export function useStore(): State {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return state;
}

if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { state = parseState(e.newValue); tell(); } });

export const addToPantry = (name: string) => update((s) => {
  const n = name.trim().toLowerCase().slice(0, 40);
  return n && !s.pantry.includes(n) ? { pantry: [...s.pantry, n] } : {};
});
export const removeFromPantry = (name: string) => update((s) => ({ pantry: s.pantry.filter((p) => p !== name) }));
export const toggleSaved = (id: string) => update((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [id, ...s.saved] }));

export const isImported = (r: Recipe) => r.id.startsWith('i-');
export const addImported = (r: Recipe) => update((s) => ({ imported: [r, ...s.imported.filter((x) => x.id !== r.id)], saved: s.saved.includes(r.id) ? s.saved : [r.id, ...s.saved] }));
export const removeImported = (id: string) => update((s) => ({ imported: s.imported.filter((r) => r.id !== id), saved: s.saved.filter((x) => x !== id), week: s.week.map((d) => d.filter((x) => x !== id)) }));

export const addToDay = (day: number, id: string) => update((s) => ({ week: s.week.map((d, i) => (i === day && !d.includes(id) ? [...d, id] : d)) }));
export const removeFromDay = (day: number, id: string) => update((s) => ({ week: s.week.map((d, i) => (i === day ? d.filter((x) => x !== id) : d)) }));
export const clearWeek = () => update(() => ({ week: Array.from({ length: 7 }, () => []) }));

/** A new list. A line stays ticked only while the amount it was ticked for is the same. */
function relist(s: State, list: Entry[]): Partial<State> {
  const before = new Map(mergeList(s.list).map((l) => [l.key, l.amount]));
  return { list, ticked: mergeList(list).filter((l) => s.ticked.includes(l.key) && before.get(l.key) === l.amount).map((l) => l.key) };
}
const entries = (s: State, r: Recipe, source: string): Entry[] => r.ingredients
  .filter((i) => !(s.staples && isStaple(keyOf(i.name))))
  .map((i) => ({ source, label: r.name, name: i.name, measure: i.measure }));

export const onList = (s: State, id: string) => s.list.some((e) => e.source === `recipe:${id}`);
export const toggleOnList = (r: Recipe) => update((s) => {
  const source = `recipe:${r.id}`;
  return relist(s, onList(s, r.id) ? s.list.filter((e) => e.source !== source) : [...s.list, ...entries(s, r, source)]);
});
/** Puts the whole week on the list. Doing it again replaces the earlier week, so nothing is counted twice. */
export const shopWeek = (find: (id: string) => Recipe | undefined) => update((s) => {
  const planned = new Set(s.week.flat());
  const rest = s.list.filter((e) => !e.source.startsWith('week:') && !planned.has(e.source.replace('recipe:', '')));
  return relist(s, [...rest, ...s.week.flatMap((day, i) => day.flatMap((id) => { const r = find(id); return r ? entries(s, r, `week:${i}`) : []; }))]);
});
export const addItem = (name: string) => update((s) => {
  const n = name.trim().slice(0, 80);
  if (!n) return {};
  const next = relist(s, [...s.list, { source: 'typed', label: '', name: n, measure: '' }]);
  return { ...next, ticked: next.ticked!.filter((k) => k !== keyOf(n)) };
});
export const toggleTick = (key: string) => update((s) => ({ ticked: s.ticked.includes(key) ? s.ticked.filter((k) => k !== key) : [...s.ticked, key] }));
export const removeLines = (keys: string[]) => update((s) => relist(s, s.list.filter((e) => !keys.includes(keyOf(e.name)))));
