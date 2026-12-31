import { useState } from 'preact/hooks';
import { Basket, Close, Plus } from '../icons.tsx';
import { searchRecipes } from '../lib/match.ts';
import { addToDay, clearWeek, removeFromDay, shopWeek, useStore } from '../lib/store.ts';
import type { Recipe } from '../lib/types.ts';
import { Photo, Sheet } from '../ui.tsx';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const today = () => (new Date().getDay() + 6) % 7;
const BLOCKS = ['lemon', 'mint', 'blush', 'lemon', 'mint', 'blush', 'lemon'];

function Picker({ day, recipes, find, close }: { day: number; recipes: Recipe[]; find: (id: string) => Recipe | undefined; close: () => void }) {
  const { saved } = useStore();
  const [q, setQ] = useState('');
  const mine = saved.map(find).filter((r): r is Recipe => !!r);
  const options = q.trim() ? searchRecipes(recipes, q).slice(0, 20) : mine;
  return (
    <Sheet title={`What's for ${DAYS[day]}?`} close={close}>
      {(leave) => <>
      <div class="field"><input type="search" autoFocus value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Search recipes" aria-label="Search recipes" /></div>
      <p class="note">{q.trim() ? (options.length ? 'Results' : 'No recipes found') : mine.length ? 'Your saved recipes' : 'Search for a dish, or save recipes to see them here.'}</p>
      <ul class="picks">{options.map((r) => <li key={r.id}><button type="button" onClick={() => { addToDay(day, r.id); leave(); }}><span class="plate"><Photo recipe={r} /></span>{r.name}</button></li>)}</ul>
      </>}
    </Sheet>
  );
}

export function Planner({ recipes, find }: { recipes: Recipe[]; find: (id: string) => Recipe | undefined }) {
  const { week, list } = useStore();
  const [day, setDay] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  const planned = week.flat().filter(find).length;
  return (
    <div class="results">
      <div class="results-top basil">
        <h1 tabIndex={-1}>Your week</h1>
        <div class="actions">
          <button type="button" class="btn btn-lemon btn-big" disabled={!planned} onClick={() => { shopWeek(find); setAdded(true); }}><Basket />Shop this week</button>
          {planned > 0 && <button type="button" class="btn btn-cream btn-big" onClick={() => { if (confirm('Clear the whole week?')) { clearWeek(); setAdded(false); } }}>Clear week</button>}
        </div>
        <p role="status">{added && list.some((e) => e.source.startsWith('week:')) ? <>Added to your <a href="/list">shopping list</a>.</> : planned ? '' : 'Pick a recipe for any day, then get one shopping list for all of them.'}</p>
      </div>
      <ol class="week">
        {DAYS.map((name, i) => (
          <li key={name} class={`day ${BLOCKS[i]}`}>
            <h2>{name}{i === today() && <span class="today">Today</span>}</h2>
            <ul>
              {week[i]!.map((id) => {
                const r = find(id);
                return r && <li key={id}><a href={`/recipe/${id}`}><span class="plate"><Photo recipe={r} /></span>{r.name}</a><button type="button" class="icon-btn" aria-label={`Remove ${r.name} from ${name}`} onClick={() => { removeFromDay(i, id); setAdded(false); }}><Close /></button></li>;
              })}
            </ul>
            <button type="button" class="btn btn-cream" onClick={() => { setDay(i); setAdded(false); }} aria-label={`Add a recipe to ${name}`}><Plus />Add</button>
          </li>
        ))}
      </ol>
      {day !== null && <Picker day={day} recipes={recipes} find={find} close={() => setDay(null)} />}
    </div>
  );
}
