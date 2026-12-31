import { useMemo, useState } from 'preact/hooks';
import { Search } from '../icons.tsx';
import { rankByPantry, searchRecipes, type Match } from '../lib/match.ts';
import { navigate, useLocation } from '../lib/router.ts';
import { update, useStore } from '../lib/store.ts';
import type { Recipe } from '../lib/types.ts';
import { Card, Message, PantryInput } from '../ui.tsx';

const PAGE = 24;
/** How far each result list was opened, so going back shows the same cards. */
const opened = new Map<string, number>();
const count = (list: string[]) => [...list.filter(Boolean).reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => a[0].localeCompare(b[0]));

function Filter({ label, name, options }: { label: string; name: string; options: [string, number][] }) {
  const { path, query } = useLocation();
  const value = query.get(name) ?? '';
  const change = (v: string) => { if (v) query.set(name, v); else query.delete(name); const q = String(query); navigate(q ? `${path}?${q}` : path, true); };
  return (
    <label class="filter">{label}
      <select value={value} onChange={(e) => change(e.currentTarget.value)}>
        <option value="">Any</option>
        {value && !options.some(([o]) => o === value) && <option value={value}>{value} (0)</option>}
        {options.map(([o, n]) => <option key={o} value={o}>{o} ({n})</option>)}
      </select>
    </label>
  );
}

/** Both kinds of results: a text search, or recipes ranked by what you have. */
export function Results({ recipes, byPantry }: { recipes: Recipe[]; byPantry: boolean }) {
  const { path, query } = useLocation();
  const { pantry, staples } = useStore();
  const q = query.get('q') ?? '', category = query.get('category') ?? '', cuisine = query.get('cuisine') ?? '', diet = query.get('diet') ?? '';
  const [text, setText] = useState(q);
  const [, redraw] = useState(0);

  const found: { recipe: Recipe; match?: Match }[] = useMemo(
    () => (byPantry ? rankByPantry(recipes, pantry, staples).map((m) => ({ recipe: m.recipe, match: m })) : searchRecipes(recipes, q).map((recipe) => ({ recipe }))),
    [recipes, byPantry, byPantry ? pantry : null, staples, q],
  );
  /** Recipes left by every filter except the named one, so each menu counts what choosing from it would give. */
  const left = (skip = '') => found.map((f) => f.recipe).filter((r) => (skip === 'category' || !category || r.category === category) && (skip === 'cuisine' || !cuisine || r.country === cuisine) && (skip === 'diet' || !diet || !!r.diet?.includes(diet)));
  const shown = new Set(left()), list = found.filter((f) => shown.has(f.recipe)), filtered = category || cuisine || diet;
  const id = `${path}${query}${byPantry ? pantry : ''}`;
  const n = opened.get(id) ?? PAGE;
  const what = byPantry ? 'Cook with what you have' : q ? `“${q}”` : [diet, cuisine, category.toLowerCase()].filter(Boolean).join(' ').replace(/^./, (c) => c.toUpperCase()) || 'All recipes';

  return (
    <div class="results">
      <div class={`results-top ${byPantry ? 'tomato' : 'lemon'}`}>
        <h1 tabIndex={-1}>{what}</h1>
        {byPantry ? (
          <>
            <PantryInput recipes={recipes} />
            <label class="check"><input type="checkbox" checked={staples} onChange={(e) => { const on = e.currentTarget.checked; update(() => ({ staples: on })); }} />I always have salt, pepper, oil and water</label>
          </>
        ) : (
          <form role="search" class="field" onSubmit={(e) => { e.preventDefault(); if (text.trim()) query.set('q', text.trim()); else query.delete('q'); navigate(`/search?${query}`, true); }}>
            <Search /><input type="search" aria-label="Search recipes" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Dish, ingredient or cuisine" enterkeyhint="search" /><button class="btn btn-ink">Search</button>
          </form>
        )}
      </div>
      <div class="bar">
        <p role="status">{list.length === 1 ? '1 recipe' : `${list.length} recipes`}</p>
        <Filter label="Kind" name="category" options={count(left('category').map((r) => r.category))} />
        <Filter label="Cuisine" name="cuisine" options={count(left('cuisine').map((r) => r.country))} />
        <Filter label="Diet" name="diet" options={count(left('diet').flatMap((r) => r.diet ?? []))} />
      </div>
      {diet && <p>Diet labels come from Wikibooks contributors. If you have an allergy, check every ingredient yourself.</p>}
      {list.length > 0 ? (
        <ul class="cards">{list.slice(0, n).map((f) => <Card key={f.recipe.id} {...f} />)}</ul>
      ) : byPantry && !pantry.length ? (
        <Message title="Nothing in your kitchen yet"><p>Add an ingredient above to see what you can cook.</p></Message>
      ) : (
        <Message title="No recipes found">
          <p>{filtered ? 'Try removing a filter.' : 'Try a simpler word, such as one ingredient or a cuisine.'}</p>
          {filtered && <button type="button" class="btn btn-ink" onClick={() => navigate(q ? `${path}?q=${encodeURIComponent(q)}` : path, true)}>Clear filters</button>}
        </Message>
      )}
      {list.length > n && <button type="button" class="btn btn-ink btn-big more" onClick={() => { opened.set(id, n + PAGE); redraw(n); }}>Show more</button>}
    </div>
  );
}
