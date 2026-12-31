import { useState } from 'preact/hooks';
import { Basket, Calendar, Check, Pot } from '../icons.tsx';
import { blockOf, useSteps } from '../lib/catalog.ts';
import { covers, isStaple, keyOf } from '../lib/match.ts';
import { navigate } from '../lib/router.ts';
import { addToDay, isImported, onList, removeFromDay, removeImported, toggleOnList, useStore } from '../lib/store.ts';
import type { Recipe, Step } from '../lib/types.ts';
import { LoadFailed, Photo, SaveButton, Sheet } from '../ui.tsx';
import { DAYS, today } from './Planner.tsx';

function Steps({ steps }: { steps: Step[] }) {
  return <ol class="steps">{steps.map((s, i) => <li key={i}>{s.title && <h3>{s.title}</h3>}<p>{s.text}</p></li>)}</ol>;
}

function CatalogSteps({ id }: { id: string }) {
  const steps = useSteps();
  if (steps.status === 'failed') return <LoadFailed retry={steps.retry} />;
  if (steps.status === 'loading') return <p role="status">Loading the steps…</p>;
  return <Steps steps={steps.data[id] ?? []} />;
}

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'the original'; } };

export function RecipePage({ recipe }: { recipe: Recipe }) {
  const s = useStore();
  const { pantry, staples, week } = s;
  const [planning, setPlanning] = useState(false);
  const listed = onList(s, recipe.id), days = DAYS.filter((_, i) => week[i]!.includes(recipe.id));
  const keys = pantry.map(keyOf);
  const has = (name: string) => { const k = keyOf(name); return (staples && isStaple(k)) || keys.some((h) => covers(h, k)); };
  return (
    <article class="recipe">
      <header class={`recipe-top ${blockOf(recipe)}`}>
        <div>
          <p class="recipe-about">
            {recipe.country && <a href={`/search?country=${encodeURIComponent(recipe.country)}`}>{recipe.country}</a>}
            {recipe.category && <a href={`/search?category=${encodeURIComponent(recipe.category)}`}>{recipe.category}</a>}
          </p>
          <h1 tabIndex={-1}>{recipe.name}</h1>
          {recipe.serves && <p class="serves">{/serv|make/i.test(recipe.serves) ? recipe.serves : `Serves ${recipe.serves}`}</p>}
          <div class="actions">
            <a class="btn btn-ink btn-big" href={`/cook/${recipe.id}`}><Pot />Start cooking</a>
            <SaveButton recipe={recipe} wide />
            <button type="button" class="btn btn-cream" aria-pressed={listed} onClick={() => toggleOnList(recipe)}>{listed ? <Check /> : <Basket />}{listed ? 'On your list' : 'Add to list'}</button>
            <button type="button" class="btn btn-cream" onClick={() => setPlanning(true)}><Calendar />{days.length ? `On ${days.map((d) => d.slice(0, 3)).join(', ')}` : 'Plan it'}</button>
          </div>
        </div>
        <Photo recipe={recipe} big eager />
      </header>
      <div class="recipe-body">
        <section class="ingredients" tabIndex={0} aria-label="Ingredients">
          <h2>Ingredients</h2>
          <ul>
            {recipe.ingredients.map((i, n) => {
              const mark = pantry.length > 0 && has(i.name);
              return <li key={n} class={mark ? 'has' : ''}><span>{i.name}{mark && <span class="tick"><Check size={16} /><span class="sr">you have this</span></span>}</span><span class="measure">{i.measure}</span></li>;
            })}
          </ul>
        </section>
        <section class="method">
          <h2>Method</h2>
          {recipe.unused && <p class="gap">The original recipe doesn't say what to do with {new Intl.ListFormat('en').format(recipe.unused.map((u) => u.toLowerCase()))}.{recipe.video ? ' The video may show it.' : ''}</p>}
          {recipe.steps ? <Steps steps={recipe.steps} /> : <CatalogSteps id={recipe.id} />}
          <p class="links">
            {recipe.video && <a href={recipe.video} target="_blank" rel="noopener noreferrer">Watch the video</a>}
            {recipe.source && <a href={recipe.source} target="_blank" rel="noopener noreferrer">Original at {host(recipe.source)}</a>}
            {isImported(recipe) && <button type="button" class="text-btn" onClick={() => { if (confirm(`Delete “${recipe.name}”? You can import it again from its link.`)) { removeImported(recipe.id); navigate('/saved', true); } }}>Delete this import</button>}
          </p>
        </section>
      </div>
      {planning && (
        <Sheet title="Which day?" close={() => setPlanning(false)}>
          <ul class="day-picks">
            {DAYS.map((d, i) => { const on = week[i]!.includes(recipe.id); return <li key={d}><button type="button" class={`btn ${on ? 'btn-lemon' : 'btn-cream'}`} aria-pressed={on} onClick={() => (on ? removeFromDay : addToDay)(i, recipe.id)}>{on && <Check />}{d}{i === today() && ' (today)'}</button></li>; })}
          </ul>
          <a class="btn btn-ink" href="/week">See your week</a>
        </Sheet>
      )}
    </article>
  );
}
