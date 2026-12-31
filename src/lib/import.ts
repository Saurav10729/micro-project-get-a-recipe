import { splitSteps } from './steps.ts';
import type { Ingredient, Recipe, Step } from './types.ts';

export type ImportError = 'bad-url' | 'not-allowed' | 'refused' | 'missing' | 'no-recipe' | 'too-big' | 'unreachable';

/** The address to fetch, or null if it isn't an ordinary public https page. */
export function publicUrl(input: string): URL | null {
  let u: URL;
  try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`); } catch { return null; }
  if (u.protocol === 'http:') u.protocol = 'https:';
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  // Every numeric address is refused, public or not: recipe sites have names.
  if (h.startsWith('[') || /^[\d.]+$/.test(h) || !h.includes('.') || /\.(local|localhost|internal|home|lan|arpa|test|invalid|onion)$/.test(h)) return null;
  u.hash = '';
  return u;
}

/** Whether robots.txt lets `agent` read `path`. The longest matching rule wins; on a tie, allow wins. */
export function robotsAllow(txt: string, path: string, agent: string): boolean {
  const groups: { agents: string[]; rules: [boolean, string][] }[] = [];
  let open = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*/, ''));
    if (!m) continue;
    const field = m[1]!.toLowerCase(), value = m[2]!;
    if (field === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else {
      open = false;
      if (value) groups.at(-1)?.rules.push([field === 'allow', value]);
    }
  }
  const mine = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best = -1, allowed = true;
  for (const [allow, rule] of rules) {
    const re = new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\$(?!$)/g, '\\$')}`);
    if (re.test(path) && (rule.length > best || (rule.length === best && allow))) { best = rule.length; allowed = allow; }
  }
  return allowed;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ntilde: 'ñ', ouml: 'ö', uuml: 'ü', times: '×' };
export const decode = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e: string) => {
  if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
});
/** Plain text from a value that may hold tags or entities, sometimes encoded twice. */
function text(x: unknown, max = 2000): string {
  if (typeof x === 'number') return String(x);
  if (typeof x !== 'string') return '';
  return decode(decode(x)).replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, max);
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);

function findRecipe(x: unknown, depth = 0): Obj | null {
  if (depth > 8) return null;
  if (Array.isArray(x)) { for (const y of x) { const r = findRecipe(y, depth + 1); if (r) return r; } return null; }
  if (!isObj(x)) return null;
  if (list(x['@type']).some((t) => typeof t === 'string' && /(^|\/)recipe$/i.test(t))) return x;
  return findRecipe(Object.values(x).filter((v) => typeof v === 'object'), depth + 1);
}

const AMOUNT = String.raw`(?:\d+\s+\d+[\/⁄]\d+|\d+[\/⁄]\d+|\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?)`;
const UNIT = 'tablespoons?|tbsps?|teaspoons?|tsps?|cups?|ounces?|oz|pounds?|lbs?|kilograms?|kg|grams?|g|millilit(?:er|re)s?|ml|lit(?:er|re)s?|l|cloves?|cans?|tins?|jars?|packages?|packets?|slices?|sprigs?|bunch(?:es)?|sticks?|pinch(?:es)?|dash(?:es)?|heads?|stalks?|pieces?|handfuls?|quarts?|pints?';
const LINE = new RegExp(String.raw`^((?:about\s+)?${AMOUNT}(?:\s*(?:-|–|—|to)\s*${AMOUNT})?(?:\s*\([^)]*\))?(?:[\s-]*(?:${UNIT})\b\.?)?(?:\s*\/\s*${AMOUNT}\s*(?:${UNIT})\b\.?)?(?:\s*\([^)]*\))?)\s+(?:of\s+)?(.+)$`, 'i');

/** Some recipe plugins glue notes on badly: "garlic (, minced)". */
const tidy = (s: string) => s.replace(/\n/g, ' ').replace(/,\s*\(/g, ' (').replace(/\(\s*,?\s*/g, '(').replace(/\s+/g, ' ');

/** "2 tbsp olive oil, divided" becomes "olive oil, divided" and "2 tbsp". No words are lost. */
export function splitIngredient(line: string): Ingredient {
  const m = LINE.exec(line);
  return m ? { name: m[2]!, measure: m[1]! } : { name: line, measure: '' };
}

function stepsOf(x: unknown, title?: string): Step[] {
  const out: Step[] = [];
  for (const s of list(x)) {
    if (typeof s === 'string') out.push(...splitSteps(text(s, 20_000)));
    else if (isObj(s) && s.itemListElement) out.push(...stepsOf(s.itemListElement, text(s.name, 120) || undefined));
    else if (isObj(s)) { const t = text(s.text, 5000).replace(/\n/g, ' ') || text(s.name); if (t) out.push({ text: t }); }
  }
  if (title && out[0]) out[0] = { ...out[0], title };
  return out;
}

function imageOf(x: unknown): string {
  for (const i of list(x)) {
    const u = typeof i === 'string' ? i : isObj(i) ? list(i.url ?? i.contentUrl)[0] : '';
    if (typeof u === 'string' && /^https:\/\//.test(u)) return decode(u);
  }
  return '';
}

/** Reads the schema.org recipe that most recipe sites put in their pages for search engines. */
export function parseRecipe(html: string, url: string): Omit<Recipe, 'id'> | null {
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1]!.replace(/^\s*<!--|-->\s*$/g, '').replace(/[\u0000-\u001f]/g, ' ')); } catch { continue; }
    const r = findRecipe(data);
    if (!r) continue;
    const name = text(r.name, 160).replace(/\n/g, ' ');
    const ingredients = list(r.recipeIngredient ?? r.ingredients).map((i) => tidy(text(i, 300))).filter(Boolean).slice(0, 80).map(splitIngredient);
    const steps = stepsOf(r.recipeInstructions).slice(0, 80);
    if (!name || !ingredients.length || !steps.length) continue;
    const serves = list(r.recipeYield).map((y) => text(y, 60).replace(/\(s\)/g, 's')).sort((a, b) => b.length - a.length)[0];
    return { name, category: 'Imported', country: text(list(r.recipeCuisine)[0], 40), image: imageOf(r.image), ingredients, source: url, steps, ...(serves ? { serves } : {}) };
  }
  return null;
}

/** The same page always gets the same id, so importing it again updates it. */
export async function idFor(url: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
  return `i-${[...new Uint8Array(h)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
