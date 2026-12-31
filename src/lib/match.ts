import type { Recipe } from './types.ts';

/** Phrases that name one thing. Rewritten first, so "coconut milk" never counts as milk. */
const PHRASES: [RegExp, string][] = [
  [/\b(spring onions?|scallions?|green onions?)\b/, 'scallion'],
  [/\b(sweet potato(es)?)\b/, 'sweetpotato'],
  [/\b(coconut milk|coconut cream)\b/, 'coconutmilk'],
  [/\b(condensed milk|evaporated milk)\b/, 'tinnedmilk'],
  [/\b(peanut butter)\b/, 'peanutbutter'],
  [/\b(sour cream|creme fraiche)\b/, 'sourcream'],
  [/\b(ice cream)\b/, 'icecream'],
  [/\b(cream cheese)\b/, 'creamcheese'],
  [/\b(corn ?starch|corn ?flour)\b/, 'cornstarch'],
  [/\b(baking powder)\b/, 'bakingpowder'],
  [/\b(baking soda|bicarbonate of soda)\b/, 'bakingsoda'],
  [/\b(garlic cloves?|cloves? garlic|minced garlic)\b/, 'garlic'],
  [/\b(bell peppers?|(red|green|yellow|orange) peppers?|capsicums?)\b/, 'capsicum'],
  [/\b((red |green )?(chilli|chili|chile)(es|s)?( peppers?)?)\b(?! (powder|flake|sauce))/, 'chilli'],
  [/\b((ground |cracked )?(black |white )?peppers?( ?corns?)?)$/, 'blackpepper'],
  [/\b((sea|kosher|table|rock) salt)\b/, 'salt'],
  [/\b((plain|all[- ]purpose|self[- ]raising|white|bread) flour)\b/, 'flour'],
  [/\b(egg (yolk|white)s?)\b/, 'egg'],
  [/\b(aubergines?|egg ?plants?)\b/, 'aubergine'],
  [/\b(courgettes?|zucchinis?)\b/, 'courgette'],
  [/\b(prawns?|shrimps?)\b/, 'prawn'],
  [/\b(cilantro)\b/, 'coriander'],
  [/\b(minced beef|beef mince|ground beef)\b/, 'beef mince'],
  [/\b(chick ?peas?|garbanzo beans?)\b/, 'chickpea'],
];
const NOISE = new Set('fresh freshly chopped sliced diced minced grated crushed peeled large small medium whole of the a and or finely roughly thinly dried frozen organic ripe extra virgin boneless skinless unsalted salted chilled softened melted cooked raw'.split(' '));
/** With one of these words an ingredient is a different product: chicken is not chicken stock. */
const PRODUCT = new Set('stock broth bouillon sauce powder oil milk paste puree vinegar cream butter flour sugar noodle wine syrup jam ketchup cube seed extract essence crumb cracker sausage soup leaf gravy chutney pickle krispy krispie cake'.split(' '));

const singular = (w: string) =>
  w.length < 4 || /(ss|us|is)$/.test(w) ? w
    : /ies$/.test(w) ? `${w.slice(0, -3)}y`
      : /(oes|ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2)
        : /leaves$/.test(w) ? `${w.slice(0, -3)}f`
          : /s$/.test(w) ? w.slice(0, -1) : w;

const cache = new Map<string, string>();

/** A stable key for an ingredient: "Garlic Cloves" and "garlic, minced" both give "garlic". */
export function keyOf(name: string): string {
  let key = cache.get(name);
  if (key !== undefined) return key;
  let s = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/,.*$/, '').replace(/[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [from, to] of PHRASES) s = s.replace(from, to);
  const words = s.split(/[\s-]+/).map(singular).filter((w) => w && !NOISE.has(w));
  key = words.length ? words.join(' ') : s || name.trim().toLowerCase();
  cache.set(name, key);
  return key;
}

/** Someone who types "cheese" means whichever cheese the recipe asks for. */
const KINDS: Record<string, string[]> = {
  cheese: 'parmesan cheddar mozzarella feta gruyere ricotta mascarpone halloumi gouda emmental stilton brie paneer'.split(' '),
  pasta: 'spaghetti penne macaroni linguine fettuccine tagliatelle lasagne rigatoni farfalle fusilli orzo'.split(' '),
  fish: 'salmon cod haddock tuna mackerel tilapia snapper trout herring monkfish'.split(' '),
};

/** Whether having `have` covers `need`. Both are keys. Broad covers specific, not the other way round. */
export function covers(have: string, need: string): boolean {
  if (have === need) return true;
  if (KINDS[have]?.some((k) => covers(k, need))) return true;
  const h = have.split(' '), n = need.split(' ');
  if (!h.every((w) => n.includes(w))) return false;
  return !n.some((w) => PRODUCT.has(w) && !h.includes(w));
}

const STAPLES = ['salt', 'blackpepper', 'water', 'oil', 'olive oil', 'vegetable oil', 'sunflower oil'];
export const isStaple = (key: string) => STAPLES.includes(key) || key.split(' ').includes('water') || key === 'salt blackpepper';

export interface Match { recipe: Recipe; have: number; used: number; total: number; missing: string[] }

/** Work done once per recipe and kept, so moving between pages stays smooth on slow phones. */
function once<K extends object, V>(work: (k: K) => V) {
  const kept = new WeakMap<K, V>();
  return (k: K): V => { let v = kept.get(k); if (v === undefined) { v = work(k); kept.set(k, v); } return v; };
}
const needs = once((r: Recipe) => {
  const all = new Map<string, string>();
  for (const i of r.ingredients) { const key = keyOf(i.name); if (!all.has(key)) all.set(key, i.name); }
  return { all, noStaples: new Map([...all].filter(([key]) => !isStaple(key))) };
});

export function matchRecipe(recipe: Recipe, pantry: string[], staples: boolean): Match {
  const need = needs(recipe)[staples ? 'noStaples' : 'all'];
  const missing: string[] = [];
  for (const [key, name] of need) if (!pantry.some((h) => covers(h, key))) missing.push(name);
  const used = pantry.filter((h) => [...need.keys()].some((k) => covers(h, k))).length;
  return { recipe, have: need.size - missing.length, used, total: need.size, missing };
}

/** Recipes that use something you have, best first: the more of your items it uses the better, and every missing item costs a little. */
export function rankByPantry(recipes: Recipe[], pantry: string[], staples: boolean): Match[] {
  const keys = pantry.map(keyOf);
  if (!keys.length) return [];
  const score = (m: Match) => m.used - m.missing.length * 0.1;
  return recipes.map((r) => matchRecipe(r, keys, staples)).filter((m) => m.have > 0)
    .sort((a, b) => score(b) - score(a) || a.missing.length - b.missing.length || byName(a.recipe.name, b.recipe.name));
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = once((r: Recipe) => ({ name: fold(r.name), about: fold(`${r.category} ${r.country}`), ing: fold(r.ingredients.map((i) => i.name).join(' ')) }));
const byName = new Intl.Collator('en').compare;

/** Search by dish, ingredient, category or country. Every word must be found; name matches come first. */
export function searchRecipes(recipes: Recipe[], query: string): Recipe[] {
  const asked = fold(query).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !['recipe', 'recipes', 'with', 'and'].includes(w));
  if (!asked.length) return recipes;
  const wanted = asked.map((w) => ({ stem: singular(w), start: new RegExp(`\\b${singular(w)}`, 'u') }));
  const hits: { r: Recipe; score: number }[] = [];
  for (const r of recipes) {
    const { name, about, ing } = words(r);
    let score = 0;
    for (const { stem, start } of wanted) {
      const s = start.test(name) ? 6 : name.includes(stem) ? 4 : about.includes(stem) ? 2 : start.test(ing) ? 1 : 0;
      if (!s) { score = 0; break; }
      score += s;
    }
    if (score) hits.push({ r, score });
  }
  return hits.sort((a, b) => b.score - a.score || byName(a.r.name, b.r.name)).map((h) => h.r);
}

/** Ingredient names for suggestions: one label per key, most used first. */
export const ingredientNames = once((recipes: Recipe[]): string[] => {
  const seen = new Map<string, Map<string, number>>();
  for (const r of recipes) for (const i of r.ingredients) {
    const key = keyOf(i.name), label = i.name.trim().toLowerCase();
    const labels = seen.get(key) ?? new Map<string, number>();
    labels.set(label, (labels.get(label) ?? 0) + 1);
    seen.set(key, labels);
  }
  return [...seen.entries()].filter(([key]) => !isStaple(key))
    .map(([, l]) => ({ n: [...l.values()].reduce((a, b) => a + b), label: [...l].sort((a, b) => b[1] - a[1])[0]![0] }))
    .sort((a, b) => b.n - a.n).map((x) => x.label);
});
