import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { honestDiet } from '../../src/lib/diet.ts';
import type { Details, Recipe } from '../../src/lib/types.ts';
import { ingredientsOf, introOf, notesOf, plain, sections, stepsOfPage, summaryOf } from '../../src/lib/wikitext.ts';

const catalog: Recipe[] = JSON.parse(readFileSync('public/data/catalog.json', 'utf8'));
const details: Record<string, Details> = JSON.parse(readFileSync('public/data/details.json', 'utf8'));

describe('wikitext', () => {
  it('keeps the words and drops the markup', () => {
    expect(plain("Add the [[Cookbook:Onion|onions]] and '''stir''' in [[Cookbook:Olive Oil]].<ref>A book</ref><!-- why? -->")).toBe('Add the onions and stir in Olive Oil.');
    expect(plain('[[File:Pie.jpg|thumb|A [[pie]] on a plate]]Serve.')).toBe('Serve.');
    expect(plain('<script>alert(1)</script>Stir')).not.toContain('<');
  });
  it('writes temperatures and amounts out', () => {
    expect(plain('Bake at {{convert|350|F|C}} for 1 hour')).toBe('Bake at 350°F (175°C) for 1 hour');
    expect(plain('{{frac|1|2}} cup')).toMatch(/1\/2 cup|½ cup/);
  });
  it('cuts a page at its main headings', () => {
    const s = sections('Intro\n== Ingredients ==\n* 1 egg\n=== Sauce ===\n* salt\n==Procedure==\n# Boil');
    expect([...s.keys()]).toEqual(['', 'ingredients', 'procedure']);
    expect(s.get('ingredients')).toContain('=== Sauce ===');
  });
  it('reads ingredients from lists, with their part of the dish', () => {
    expect(ingredientsOf('=== Dough ===\n* 2 cups [[Cookbook:Flour|flour]]\n=== Filling ===\n* 3 ea. [[Cookbook:Apple|apples]], sliced')).toEqual([{ name: 'Flour', measure: '2 cups', group: 'Dough' }, { name: 'Apples, sliced', measure: '3', group: 'Filling' }]);
  });
  it('reads ingredients from tables, without totals and baker percentages', () => {
    expect(ingredientsOf('{| class="wikitable"\n! Ingredient !! Weight !! Baker\'s %\n|-\n| Flour || 500 g || 100%\n|-\n| Total || 500 g || 100%\n|}')).toEqual([{ name: 'Flour', measure: '500 g' }]);
  });
  it('reads steps, headings and details under a step', () => {
    expect(stepsOfPage('=== Sauce ===\n# melt the butter\n#* do not brown it\n# Serve.')).toEqual([{ title: 'Sauce', text: 'Melt the butter. Do not brown it' }, { text: 'Serve.' }]);
  });
  it('reads the summary box, notes and introduction', () => {
    expect(summaryOf('{{recipe summary\n| Category = Soup\n| Servings = 4\n| Time = prep:10 minutes<br>cook:1 hour\n| Difficulty = 2\n}}')).toMatchObject({ servings: '4', difficulty: '2', time: 'Prep: 10 minutes, cook: 1 hour' });
    expect(notesOf('* Use fresh bread for this.\n* ok')).toEqual(['Use fresh bread for this.']);
    expect(introOf("{{nav}}\n'''Pho''' is a noodle soup from Vietnam, eaten at any time of day.")).toBe('Pho is a noodle soup from Vietnam, eaten at any time of day.');
  });
});

describe('diet labels', () => {
  const ing = (...n: string[]) => n.map((name) => ({ name, measure: '' }));
  it('drops a label its ingredients contradict', () => {
    expect(honestDiet(['Vegetarian'], ing('Onions', 'Beef stock'))).toEqual([]);
    expect(honestDiet(['Vegan', 'Vegetarian'], ing('Flour', 'Eggs'))).toEqual(['Vegetarian']);
    expect(honestDiet(['Gluten-free'], ing('Pork ribs', 'Soy sauce'))).toEqual([]);
  });
  it('knows plant versions', () => {
    expect(honestDiet(['Vegan'], ing('Soy milk', 'Peanut butter', 'Coconut cream'))).toEqual(['Vegan']);
    expect(honestDiet(['Gluten-free'], ing('Chickpea flour', 'Rice noodles'))).toEqual(['Gluten-free']);
  });
});

describe('the catalog', () => {
  it('has no markup left in any text', () => {
    for (const r of catalog) {
      const d = details[r.id]!;
      const all = [r.name, r.serves, r.time, d.about, d.photo.by, ...(d.notes ?? []), ...r.ingredients.flatMap((i) => [i.name, i.measure, i.group]), ...d.steps.flatMap((s) => [s.title, s.text])];
      for (const t of all) expect(t ?? '', r.name).not.toMatch(/\{\{|\}\}|\[\[|\]\]|'''|<\/?[a-z]+|&\w+;|undefined|NaN/);
    }
  });
  it('credits every recipe and photo, and only uses photos it may publish', () => {
    for (const r of catalog) {
      const { photo } = details[r.id]!;
      expect(r.source, r.name).toMatch(/^https:\/\/en\.wikibooks\.org\/wiki\/Cookbook:/);
      expect(photo.page, r.name).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(photo.license, r.name).toMatch(/^(public domain|CC0|CC BY(-SA)? \d)/);
      if (photo.license.startsWith('CC BY')) { expect(photo.by, r.name).toBeTruthy(); expect(photo.licenseUrl, r.name).toMatch(/^https:\/\/creativecommons\.org\//); }
      for (const u of [r.image, r.small]) expect(u, r.name).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//);
    }
  });
  it('gives each recipe its own id', () => { expect(new Set(catalog.map((r) => r.id)).size).toBe(catalog.length); });
});
