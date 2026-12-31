import { keyOf } from './match.ts';
import { parseNumber } from './steps.ts';

/** One line someone put on the list. `source` says where it came from: a recipe, a day of the plan, or typed in. */
export interface Entry { source: string; label: string; name: string; measure: string }
export interface Line { key: string; name: string; amount: string; from: string[] }

const UNITS: [RegExp, string, number][] = [
  [/^(kg|kilos?|kilograms?)\b/, 'g', 1000], [/^(g|grams?|gr)\b/, 'g', 1],
  [/^(ml|millilit(er|re)s?)\b/, 'ml', 1], [/^(l|lit(er|re)s?)\b/, 'ml', 1000],
  [/^(tbsps?|tbs|tbls?|tblsp|tbl|tablespoons?)\b/, 'tbsp', 1], [/^(tsps?|teaspoons?)\b/, 'tsp', 1],
  [/^cups?\b/, 'cup', 1], [/^(oz|ounces?)\b/, 'oz', 1], [/^(lbs?|pounds?)\b/, 'lb', 1],
  [/^cloves?\b/, 'clove', 1], [/^(cans?|tins?)\b/, 'can', 1], [/^slices?\b/, 'slice', 1],
  [/^sprigs?\b/, 'sprig', 1], [/^bunch(es)?\b/, 'bunch', 1], [/^sticks?\b/, 'stick', 1], [/^pinch(es)?\b/, 'pinch', 1],
];
const PREP = /\b(large|small|medium|whole|chopped|sliced|diced|minced|grated|crushed|peeled|beaten|finely|roughly|thinly|freshly|fresh|cubed|melted|softened|shredded|halved|quartered|ground|dried|cut|of|and|to taste|to serve)\b/g;
const QTY = /^(\d+\s+\d\/\d|\d+\/\d|\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?)\s*/;

/** Reads "2 tbsp chopped" as 2 tbsp. Anything not fully understood gives null and is shown as written. */
export function parseMeasure(measure: string): { qty: number; unit: string } | null {
  let s = measure.trim().toLowerCase().replace(/⁄/g, '/').replace(/\s+/g, ' ');
  const q = QTY.exec(s);
  if (!q) return null;
  const qty = parseNumber(q[1]!);
  s = s.slice(q[0].length).trim();
  let unit = '', factor = 1;
  for (const [re, u, f] of UNITS) {
    const m = re.exec(s);
    if (m) { unit = u; factor = f; s = s.slice(m[0].length); break; }
  }
  // "200g/7oz" states the same amount twice; the second one is dropped.
  if (unit) s = s.replace(/^\s*[/(]\s*[\d.½¼¾\s/]+\s*(oz|lb|g|ml|fl oz|cups?)\)?/, '');
  s = s.replace(PREP, '').replace(/[.,\s]/g, '');
  return s || !Number.isFinite(qty) ? null : { qty: qty * factor, unit };
}

const FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];

export function formatQty(qty: number, unit: string): string {
  if (unit === 'g' && qty >= 1000) return `${+(qty / 1000).toFixed(2)} kg`;
  if (unit === 'ml' && qty >= 1000) return `${+(qty / 1000).toFixed(2)} l`;
  if (unit === 'g' || unit === 'ml') return `${+qty.toFixed(0) || +qty.toFixed(1)} ${unit}`;
  const whole = Math.floor(qty + 0.02), rest = qty - whole;
  const frac = Math.abs(rest) < 0.03 ? '' : FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.03)?.[1];
  const n = frac === undefined ? String(+qty.toFixed(2)) : `${whole || (frac ? '' : 0)}${frac}`;
  if (!unit) return n;
  const word = qty > 1 && !['tbsp', 'tsp', 'oz', 'lb'].includes(unit) ? (/(ch)$/.test(unit) ? `${unit}es` : `${unit}s`) : unit;
  return `${n} ${word}`;
}

interface Group { name: string; sums: Map<string, number>; raw: string[]; from: string[] }

/** Combines entries for the same ingredient. Adds up amounts whose units match, keeps the rest side by side. */
export function mergeList(entries: Entry[]): Line[] {
  const groups = new Map<string, Group>();
  for (const e of entries) {
    const key = keyOf(e.name);
    if (key === 'water') continue;
    const g: Group = groups.get(key) ?? { name: e.name, sums: new Map(), raw: [], from: [] };
    groups.set(key, g);
    if (e.label && !g.from.includes(e.label)) g.from.push(e.label);
    const m = parseMeasure(e.measure);
    if (m) g.sums.set(m.unit, (g.sums.get(m.unit) ?? 0) + m.qty);
    else if (e.measure.trim() && !g.raw.includes(e.measure.trim())) g.raw.push(e.measure.trim());
  }
  return [...groups].map(([key, g]) => ({
    key, name: g.name, from: g.from,
    amount: [...[...g.sums].map(([u, q]) => formatQty(q, u)), ...g.raw].join(' + '),
  }));
}
