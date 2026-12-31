// Downloads every recipe from TheMealDB (26 calls) and writes the two files the site reads.
//   npm run catalog                 from the API
//   npm run catalog -- <folder>     from a.json ... z.json saved earlier
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { judge } from '../src/lib/complete.ts';
import { splitSteps } from '../src/lib/steps.ts';

const from = process.argv[2];
const API = 'https://www.themealdb.com/api/json/v1/1/search.php?f=';
const clean = (s) => (s ?? '').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const https = (s) => { try { const u = new URL(clean(s).replace(/^http:/, 'https:')); return u.protocol === 'https:' ? u.href : undefined; } catch { return undefined; } };

async function letter(l) {
  if (from) return JSON.parse(await readFile(join(from, `${l}.json`), 'utf8')).meals ?? [];
  const res = await fetch(API + l, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${l}: HTTP ${res.status}`);
  return (await res.json()).meals ?? [];
}

const letters = [...'abcdefghijklmnopqrstuvwxyz'], meals = [];
for (let i = 0; i < letters.length; i += 4) meals.push(...(await Promise.all(letters.slice(i, i + 4).map(letter))).flat());

const index = [], steps = {};
for (const m of new Map(meals.map((m) => [m.idMeal, m])).values()) {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = clean(m[`strIngredient${i}`]);
    if (name) ingredients.push({ name, measure: clean(m[`strMeasure${i}`]) });
  }
  const s = splitSteps(m.strInstructions ?? '');
  const serves = s.length > 1 && /^(?:serves|servings|makes)?[\s:]*(\d+(?:\s*[-–]\s*\d+)?)(?:\s*servings?)?$/i.exec(s.at(-1).text)?.[1];
  if (serves) s.pop();
  if (!clean(m.strMeal) || !ingredients.length || !s.length) { console.warn('skipped', m.idMeal, m.strMeal); continue; }
  const verdict = judge(clean(m.strMeal), ingredients, s);
  if (!verdict.keep) { console.warn(`left out ${m.idMeal} ${clean(m.strMeal)}: ${verdict.why}`); continue; }
  index.push({ id: m.idMeal, name: clean(m.strMeal).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), category: clean(m.strCategory), country: clean(m.strCountry), image: https(m.strMealThumb) ?? '', ingredients, video: https(m.strYoutube), source: https(m.strSource), serves: serves || undefined, unused: verdict.unused.length ? verdict.unused : undefined });
  steps[m.idMeal] = s;
}
if (index.length < 700) throw new Error(`Only ${index.length} recipes. Not overwriting the catalog.`);
index.sort((a, b) => a.name.localeCompare(b.name));
const out = new URL('../public/data/', import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL('catalog.json', out), JSON.stringify(index));
await writeFile(new URL('steps.json', out), JSON.stringify(steps));
console.log(`${index.length} recipes`);
