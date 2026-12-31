import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { judge } from '../../src/lib/complete.ts';
import { covers, ingredientNames, keyOf, matchRecipe, rankByPantry, searchRecipes } from '../../src/lib/match.ts';
import { formatQty, mergeList, parseMeasure } from '../../src/lib/shopping.ts';
import { findTimers, splitSteps } from '../../src/lib/steps.ts';
import type { Details, Recipe } from '../../src/lib/types.ts';

const catalog: Recipe[] = JSON.parse(readFileSync('public/data/catalog.json', 'utf8'));
const details: Record<string, Details> = JSON.parse(readFileSync('public/data/details.json', 'utf8'));

describe('steps', () => {
  it('drops numbering and boxes, keeps headings as titles', () => {
    expect(splitSteps('step 1\r\nMake the batter.\r\n\r\n▢\r\n2. Fry it.\r\n3\r\nServe hot.')).toEqual([{ text: 'Make the batter.' }, { text: 'Fry it.' }, { text: 'Serve hot.' }]);
    expect(splitSteps('For the sauce:\nMelt the butter.')).toEqual([{ title: 'For the sauce', text: 'Melt the butter.' }]);
  });
  it('does not take an amount for a step number', () => {
    expect(splitSteps('2.5 cups of flour go in.\n12 cups of water next.')[0]!.text).toBe('2.5 cups of flour go in.');
  });
  it('breaks up a wall of text without losing words', () => {
    const wall = 'Heat the oil in a pan. Add the onion and cook it slowly until soft. '.repeat(12).trim();
    const out = splitSteps(wall);
    expect(out.length).toBeGreaterThan(2);
    expect(out.map((s) => s.text).join(' ')).toBe(wall);
  });
  it('gives every catalog recipe usable steps', () => {
    for (const r of catalog) {
      const s = details[r.id]!.steps;
      expect(s.length, r.name).toBeGreaterThan(0);
      for (const x of s) expect(x.text, r.name).not.toMatch(/^(step\s*\d+|\d+[.)]?|▢)$/i);
    }
  });
});

describe('complete recipes', () => {
  const ing = (...n: string[]) => n.map((name) => ({ name, measure: '' }));
  const say = (text: string) => [{ text: text.padEnd(70, '.') }];
  it('drops recipes that cannot be cooked as written', () => {
    expect(judge('Bread omelette', ing('Bread', 'Egg'), [{ text: 'Make and enjoy' }]).keep).toBe(false);
    expect(judge('Ramen Noodles with Egg', ing('Noodles', 'Egg', 'Soy Sauce', 'Spring Onions'), say('Boil the egg and steep it in soy sauce for hours')).keep).toBe(false);
  });
  it('accepts group words and "all the ingredients"', () => {
    expect(judge('Slaw', ing('Carrots', 'Cumin', 'Paprika'), say('Shred the vegetables and stir in the spices'))).toEqual({ keep: true, unused: [] });
    expect(judge('Dip', ing('Avocado', 'Lime', 'Garlic'), say('Blend all the ingredients until smooth'))).toEqual({ keep: true, unused: [] });
  });
  it('is applied to the catalog', () => {
    for (const r of catalog) expect(judge(r.name, r.ingredients, details[r.id]!.steps).keep, r.name).toBe(true);
  });
  it('splits a one-paragraph method into steps', () => {
    expect(splitSteps('Bring the salted water to a rolling boil in a large pan. Add the grits and stir them well. Cover the pan and cook for 15 minutes until thick. Cool, then serve.').length).toBeGreaterThan(1);
    expect(splitSteps('1.Boil eggs.\nmix the dressing.')).toEqual([{ text: 'Boil eggs.' }, { text: 'Mix the dressing.' }]);
  });
});

describe('timers', () => {
  it.each([
    ['Simmer for 20 minutes.', [1200]], ['Bake 10-15 mins', [600]], ['Rest for 1 hour 30 minutes', [5400]],
    ['Cook 1 ½ hours', [5400]], ['Leave for half an hour', [1800]], ['Chill for an hour', [3600]],
    ['Fry 30 seconds, then 2 minutes', [30, 120]], ['Preheat to 180C and add 2 eggs', []], ['a 20-minute rest', [1200]],
  ])('%s', (text, want) => expect(findTimers(text).map((t) => t.seconds)).toEqual(want));
});

describe('ingredient matching', () => {
  it.each([['Garlic Cloves', 'garlic'], ['Spring Onions', 'scallion'], ['Eggs', 'egg'], ['Tomatoes', 'tomato'], ['Red Chilli', 'chilli'], ['Red Pepper', 'capsicum'], ['Black Pepper', 'blackpepper'], ['Bay Leaves', 'bay leaf'], ['Crème Fraîche', 'sourcream'], ['Cilantro', 'coriander'], ['Ground coriander', 'corianderseed'], ['Coriander leaves, chopped', 'coriander'], ['White granulated sugar', 'sugar'], ['Pepper to taste', 'blackpepper'], ['Oil for frying', 'oil'], ['Active dry yeast', 'yeast'], ['Red bell peppers', 'capsicum']])('%s is %s', (a, b) => expect(keyOf(a)).toBe(b));
  it.each([
    ['chicken', 'Chicken Thighs', true], ['chicken', 'Chicken Stock', false], ['milk', 'Coconut Milk', false], ['butter', 'Peanut Butter', false],
    ['onion', 'Red Onions', true], ['onion', 'Spring Onions', false], ['potato', 'Sweet Potatoes', false], ['lemon', 'Lemon Juice', true],
    ['tomato', 'Tomato Puree', false], ['rice', 'Rice Vinegar', false], ['egg', 'Egg Plants', false], ['pepper', 'Red Pepper', false], ['chicken breast', 'Chicken', false],
    ['cheese', 'Parmesan', true], ['cheese', 'Cream Cheese', false], ['rice', 'Rice Krispies', false], ['pasta', 'Spaghetti', true],
  ])('having %s covers %s: %s', (have, need, want) => expect(covers(keyOf(have), keyOf(need))).toBe(want));
  it('counts what you have and lists what is missing', () => {
    const r: Recipe = { id: '1', name: 'x', category: '', country: '', image: '', ingredients: ['Lamb', 'Garlic', 'Cumin', 'Salt', 'Water'].map((name) => ({ name, measure: '' })) };
    expect(matchRecipe(r, ['lamb', 'garlic'], true)).toMatchObject({ have: 2, total: 3, missing: ['cumin'] });
    expect(matchRecipe(r, ['lamb', 'garlic'], false)).toMatchObject({ have: 2, total: 5 });
  });
  it('ranks real recipes sensibly', () => {
    const top = rankByPantry(catalog, ['beef', 'garlic', 'onion', 'tomato'], true).slice(0, 10);
    expect(top.length).toBe(10);
    for (const m of top) expect(m.have).toBeGreaterThanOrEqual(2);
    for (const m of rankByPantry(catalog, ['chicken', 'rice'], true).slice(0, 5)) expect(m.used, m.recipe.name).toBe(2);
    expect(rankByPantry(catalog, [], true)).toEqual([]);
  });
  it('suggests each ingredient once', () => {
    const keys = ingredientNames(catalog).map(keyOf);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('search', () => {
  it('puts name matches first and ignores filler words', () => {
    expect(searchRecipes(catalog, 'lamb recipes')[0]!.name).toMatch(/lamb/i);
    expect(searchRecipes(catalog, 'PHO bo')[0]!.name).toMatch(/^Phở Bò/);
    expect(searchRecipes(catalog, 'zzzz')).toEqual([]);
  });
});

describe('shopping list', () => {
  const e = (name: string, measure: string, label = 'r') => ({ source: label, label, name, measure });
  it.each([['2 tbsp chopped', 2, 'tbsp'], ['1 1/2 cups', 1.5, 'cup'], ['½ tsp', 0.5, 'tsp'], ['1.5kg', 1500, 'g'], ['200g/7oz', 200, 'g'], ['3 large', 3, ''], ['2 Tblsp', 2, 'tbsp']])('%s', (m, qty, unit) => expect(parseMeasure(m)).toEqual({ qty, unit }));
  it.each(['Juice of 1', 'to taste', '1-2', '', '2 packets'])('leaves "%s" as written', (m) => expect(parseMeasure(m)).toBeNull());
  it('adds matching units and keeps others side by side', () => {
    const [onion, butter] = mergeList([e('Onion', '1 large', 'A'), e('Onions', '2 chopped', 'B'), e('Butter', '100g'), e('Butter', '2 tbsp'), e('Butter', 'knob'), e('Water', '1 cup')]);
    expect(onion).toMatchObject({ amount: '3', from: ['A', 'B'] });
    expect(butter!.amount).toBe('100 g + 2 tbsp + knob');
  });
  it('writes amounts the way a cook would', () => {
    expect([formatQty(1.5, 'cup'), formatQty(0.25, 'tsp'), formatQty(1250, 'g'), formatQty(2, 'bunch'), formatQty(3, '')]).toEqual(['1½ cups', '¼ tsp', '1.25 kg', '2 bunches', '3']);
  });
});
