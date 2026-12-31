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
  const q = query.get('q') ?? '', category = query.get('category') ?? '', country = query.get('country') ?? '';
  const [text, setText] = useState(q);
  const [, redraw] = useState(0);

  const found: { recipe: Recipe; match?: Match }[] = useMemo(
    () => (byPantry ? rankByPantry(recipes, pantry, staples).map((m) => ({ recipe: m.recipe, match: m })) : searchRecipes(recipes, q).map((recipe) => ({ recipe }))),
    [recipes, byPantry, byPantry ? pantry : null, staples, q],
  );
  const list = found.filter(({ recipe: r }) => (!category || r.category === category) && (!country || r.country === country));
  const id = `${path}${query}${byPantry ? pantry : ''}`;
  const n = opened.get(id) ?? PAGE;
  const what = byPantry ? 'Cook with what you have' : q ? `“${q}”` : [country, category].filter(Boolean).join(' ') || 'All recipes';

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
            <Search /><input type="search" aria-label="Search recipes" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Dish, ingredient or country" enterkeyhint="search" /><button class="btn btn-ink">Search</button>
          </form>
        )}
      </div>
      <div class="bar">
        <p role="status">{list.length === 1 ? '1 recipe' : `${list.length} recipes`}</p>
        <Filter label="Kind" name="category" options={count(found.filter((f) => !country || f.recipe.country === country).map((f) => f.recipe.category))} />
        <Filter label="Country" name="country" options={count(found.filter((f) => !category || f.recipe.category === category).map((f) => f.recipe.country))} />
      </div>
      {list.length > 0 ? (
        <ul class="cards">{list.slice(0, n).map((f) => <Card key={f.recipe.id} {...f} />)}</ul>
      ) : byPantry && !pantry.length ? (
        <Message title="Nothing in your kitchen yet"><p>Add an ingredient above to see what you can cook.</p></Message>
      ) : (
        <Message title="No recipes found">
          <p>{category || country ? 'Try removing a filter.' : 'Try a simpler word, such as one ingredient or a country.'}</p>
          {(category || country) && <button type="button" class="btn btn-ink" onClick={() => navigate(q ? `${path}?q=${encodeURIComponent(q)}` : path, true)}>Clear filters</button>}
        </Message>
      )}
      {list.length > n && <button type="button" class="btn btn-ink btn-big more" onClick={() => { opened.set(id, n + PAGE); redraw(n); }}>Show more</button>}
    </div>
  );
}
