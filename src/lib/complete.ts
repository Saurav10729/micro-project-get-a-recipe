import { isStaple, keyOf } from './match.ts';
import type { Ingredient, Step } from './types.ts';

/** "Mix all the ingredients" uses every one of them without naming any. */
const ALL = /\b(all|remaining|other|rest of|dry|wet)\b[^.]{0,30}\bingredients\b|\bingredients\b[^.]{0,20}\b(together|in a|into)\b|\bfirst \w+ ingredients\b|\b(combine|mix|blend|put|place) (everything|all|ingredients|the ingredients)\b/i;
/** Words that stand in for an ingredient in instructions. */
const ALSO: Record<string, string> = {
  spaghetti: 'pasta', penne: 'pasta', macaroni: 'pasta', linguine: 'pasta', fettuccine: 'pasta', tagliatelle: 'pasta', lasagne: 'pasta|sheet', farfalle: 'pasta', rigatoni: 'pasta',
  beef: 'meat|steak|mince|patt|brisket', lamb: 'meat|mince|shank|chop|kofta', pork: 'meat|mince|chop|loin|belly|rib|shoulder', goat: 'meat', chicken: 'meat|breast|thigh|wing|drumstick|bird', turkey: 'meat|bird', duck: 'meat|bird|breast', veal: 'meat',
  salmon: 'fish|fillet', cod: 'fish|fillet', haddock: 'fish|fillet', tuna: 'fish', mackerel: 'fish|fillet', snapper: 'fish|fillet', tilapia: 'fish|fillet', sardine: 'fish', saltfish: 'fish|cod', prawn: 'shrimp|seafood', scallion: 'green onion|spring onion|scallion|onion',
  noodle: 'noodle|vermicelli|udon|pasta', rice: 'rice', aubergine: 'eggplant|aubergine', courgette: 'zucchini|courgette', chickpea: 'chick', bean: 'bean|pulse|legume', lentil: 'lentil|dal|pulse', potato: 'potato|chip|fries|wedge', bread: 'bread|bun|roll|slice|toast|loaf|baguette|pitta|pita', tofu: 'tofu', egg: 'egg|yolk|white',
  flour: 'flour|dough|batter|dry', sugar: 'sugar|jaggery|sweet', cheese: 'cheese', milk: 'milk', plantain: 'plantain|banana', sausage: 'sausage|chorizo', pasta: 'pasta',
};
/** Group words: "add the spices" covers cumin and paprika. */
const GROUPS: [RegExp, RegExp][] = [
  [/spice|season|rub\b|marinade|marinat|powder|aromatic/, /cumin|paprika|turmeric|cinnamon|clove|allspice|nutmeg|cardam|coriander|ginger|fennel|cayenne|chill?i|pepper|masala|curry|saffron|anise|oregano|thyme|rosemary|garlic|onion powder|celery salt|sugar/],
  [/\bherbs?\b|garnish|season/, /parsley|coriander|mint|basil|dill|chive|thyme|oregano|rosemary|tarragon|bay|cilantro/],
  [/\bveg(gie|etable)?s?\b|salad/, /carrot|onion|challot|shallot|leek|celer|parsnip|swede|turnip|potato|cabbage|pepper|courgette|zucchini|squash|broccoli|mushroom|cucumber|tomato|pea|sprout|lettuce|scallion|garlic/],
  [/berries|\bfruits?\b/, /berr|currant|fruit|raisin|orange|apricot/],
  [/\bnuts\b|topping|decorat|garnish|sprinkle/, /pistachio|almond|peanut|walnut|hazelnut|pecan|cashew|coconut|sesame|scallion|spring onion/],
  [/sauce|dressing|marinade|marinat/, /sauce|vinegar|honey|lemon|lime|mustard|garlic|ginger|sugar|oil|mayonnaise/],
];
const stem = (w: string) => w.replace(/(ie|y)$/, '').slice(0, 7);

/** Ingredients the method never mentions, by name or as part of a group. Leaves out seasoning everyone has. */
export function unusedIngredients(ingredients: Ingredient[], steps: Step[]): string[] {
  const text = steps.map((s) => `${s.title ?? ''} ${s.text}`).join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (ALL.test(text)) return [];
  return ingredients.filter(({ name }) => {
    const key = keyOf(name);
    if (isStaple(key)) return false;
    const raw = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
    if (GROUPS.some(([said, kind]) => said.test(text) && kind.test(raw.join(' ')))) return false;
    return ![...key.split(' '), ...raw].some((w) => w.length > 2 && text.includes(stem(w))) && !key.split(' ').some((w) => ALSO[w]?.split('|').some((a) => text.includes(a)));
  }).map((i) => i.name);
}

export type Verdict = { keep: true; unused: string[] } | { keep: false; why: string };

/**
 * Whether a recipe can be cooked from what is written. Dropped: almost no method, half the ingredients
 * never used, or an ingredient from the dish's own name never used (ramen noodles without the noodles).
 */
export function judge(name: string, ingredients: Ingredient[], steps: Step[]): Verdict {
  const length = steps.reduce((n, s) => n + s.text.length, 0);
  if (length < 60) return { keep: false, why: 'no real method' };
  const unused = unusedIngredients(ingredients, steps);
  const counted = ingredients.filter((i) => !isStaple(keyOf(i.name))).length;
  if (unused.length >= 2 && unused.length / counted >= 0.5) return { keep: false, why: `never uses ${unused.join(', ')}` };
  const title = keyOf(name.replace(/[()]/g, ' ')).split(' ');
  const main = unused.find((u) => keyOf(u).split(' ').some((w) => w.length > 3 && title.includes(w)));
  if (main && unused.length >= 2) return { keep: false, why: `never uses ${main}, which is in its name` };
  return { keep: true, unused: unused.length >= 2 ? [...new Set(unused)] : [] };
}
