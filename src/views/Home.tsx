import { useMemo, useState } from 'preact/hooks';
import { Search, Shuffle } from '../icons.tsx';
import { blockOf } from '../lib/catalog.ts';
import { ingredientNames, keyOf } from '../lib/match.ts';
import { navigate } from '../lib/router.ts';
import { addToPantry, useStore } from '../lib/store.ts';
import type { Recipe } from '../lib/types.ts';
import { PantryInput, Photo } from '../ui.tsx';
import { ImportForm } from './Import.tsx';

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;
const HERO = ['Paella de Marisco', 'Phở Bò (Vietnamese Beef Noodle Soup)', 'Warm Black Bean Salad with Kale and Tomatoes'];
/** The dish shown for each kind of food, chosen for its photo. */
const COVER = new Set(['Gulab Jamun (Fried Milk Balls in Syrup)', 'Cholley (Chickpea Curry)', 'Borscht', 'Naan', 'Fresh Mozzarella Bruschetta', 'Pancakes (North American)', 'Bibimbap', 'Chicken Tikka', 'Gyudon (Japanese Beef and Rice Bowl)', 'Strawberry Daiquiri', 'Mango Avocado Salsa', 'Barbecue Ribs', 'Makizushi (Maki Roll)', 'Quinoa Vegetable Slaw With Peanut Dressing (Gluten-Free)', 'Falafel', 'Behari Kabab', 'Filipino-style Spaghetti']);

function Surprise({ recipes }: { recipes: Recipe[] }) {
  const [dish, setDish] = useState(() => pick(recipes));
  const [turn, setTurn] = useState(0);
  return (
    <section class="surprise lemon">
      <a class="plate" href={`/recipe/${dish.id}`} key={turn} aria-hidden="true" tabIndex={-1}><Photo recipe={dish} /></a>
      <div>
        <h2>Can't decide?</h2>
        <p class="surprise-dish" aria-live="polite">How about <a href={`/recipe/${dish.id}`}>{dish.name}</a></p>
        <button type="button" class="btn btn-ink" onClick={() => { setDish(pick(recipes)); setTurn(turn + 1); }}><Shuffle />Surprise me</button>
      </div>
    </section>
  );
}

export function Home({ recipes }: { recipes: Recipe[] }) {
  const { pantry } = useStore();
  const [dish, setDish] = useState('');
  const common = useMemo(() => ingredientNames(recipes).slice(0, 40), [recipes]);
  const have = new Set(pantry.map(keyOf));
  const ideas = common.filter((c) => !have.has(keyOf(c))).slice(0, 9);
  const plates = useMemo(() => {
    const named = HERO.map((n) => recipes.find((r) => r.name === n)).filter((r): r is Recipe => !!r);
    return [...named, ...recipes.filter((r) => r.image && !named.includes(r))].slice(0, 3);
  }, [recipes]);
  const categories = useMemo(() => {
    const by = new Map<string, Recipe[]>();
    for (const r of recipes) if (r.category) by.set(r.category, [...(by.get(r.category) ?? []), r]);
    return [...by].sort((a, b) => b[1].length - a[1].length);
  }, [recipes]);

  return (
    <>
      <section class="hero tomato">
        <div class="hero-text">
          <h1 tabIndex={-1}>What's in your kitchen?</h1>
          <p>Add what you have. We'll find what to cook.</p>
          <form onSubmit={(e) => { e.preventDefault(); navigate('/cook-with'); }}>
            <PantryInput recipes={recipes} />
            <button class="btn btn-lemon btn-big" disabled={!pantry.length}>Find recipes</button>
          </form>
          <ul class="ideas" aria-label="Common ingredients">
            {ideas.map((i) => <li key={i}><button type="button" class="chip" onClick={() => addToPantry(i)}>{i}</button></li>)}
          </ul>
        </div>
        <div class="plates" aria-hidden="true">{plates.map((r) => <span class="plate" key={r.id}><Photo recipe={r} eager /></span>)}</div>
      </section>

      <section class="dish">
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (dish.trim()) navigate(`/search?q=${encodeURIComponent(dish.trim())}`); }}>
          <label for="dish">Know what you want?</label>
          <div class="field"><Search /><input id="dish" type="search" value={dish} onInput={(e) => setDish(e.currentTarget.value)} placeholder="Dumplings, Nigerian, pancakes" enterkeyhint="search" /><button class="btn btn-ink">Search</button></div>
        </form>
      </section>

      <Surprise recipes={recipes} />

      <section class="kinds">
        <h2>Or start with a kind of food</h2>
        <ul>
          {categories.map(([c, list]) => (
            <li key={c}><a class={`kind ${blockOf({ category: c })}`} href={`/search?category=${encodeURIComponent(c)}`}><span><strong>{c}</strong>{list.length} recipes</span><span class="plate"><Photo recipe={list.find((r) => COVER.has(r.name)) ?? list[0]!} /></span></a></li>
          ))}
        </ul>
      </section>

      <ImportForm />
    </>
  );
}
