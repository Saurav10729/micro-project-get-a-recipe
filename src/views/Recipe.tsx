import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { Basket, Calendar, Check, Pot } from '../icons.tsx';
import { blockOf, useDetails } from '../lib/catalog.ts';
import { covers, isStaple, keyOf } from '../lib/match.ts';
import { navigate } from '../lib/router.ts';
import { addToDay, isImported, onList, removeFromDay, removeImported, toggleOnList, useStore } from '../lib/store.ts';
import type { Details, Recipe, Step } from '../lib/types.ts';
import { LoadFailed, Photo, SaveButton, Sheet } from '../ui.tsx';
import { DAYS, today } from './Planner.tsx';

function Steps({ steps }: { steps: Step[] }) {
  return <ol class="steps">{steps.map((s, i) => <li key={i}>{s.title && <h3>{s.title}</h3>}<p>{s.text}</p></li>)}</ol>;
}

const out = { target: '_blank', rel: 'noopener noreferrer' };

export function PhotoCredit({ photo }: { photo: Details['photo'] }) {
  return <><a href={photo.page} {...out}>Photo</a>{photo.by && ` by ${photo.by}`}, {photo.licenseUrl ? <a href={photo.licenseUrl} {...out}>{photo.license}</a> : photo.license}</>;
}

function FromWikibooks({ recipe }: { recipe: Recipe }) {
  const all = useDetails();
  if (all.status === 'failed') return <LoadFailed retry={all.retry} />;
  if (all.status === 'loading') return <p role="status">Loading the steps…</p>;
  const d = all.data[recipe.id];
  if (!d) return null;
  return (
    <>
      <Steps steps={d.steps} />
      {d.notes && <div class="notes"><h3>Notes</h3><ul>{d.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
      {d.about && <div class="notes"><h3>About this dish</h3><p>{d.about}</p></div>}
      <p class="credit">
        Recipe adapted from <a href={recipe.source} {...out}>the Wikibooks Cookbook</a> by its contributors: reformatted and split into steps. Both versions are <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...out}>CC BY-SA 4.0</a>.{' '}
        <PhotoCredit photo={d.photo} />, cropped.
      </p>
    </>
  );
}

const LEVELS = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard'];
/** "4" becomes "Serves 4", "24 cookies" becomes "Makes 24 cookies". */
export function servesText(s: string): string {
  if (/serv|make/i.test(s)) return s;
  return `${/^(about |~)?[\d–\-\s]+(people|persons|$|,|\()/i.test(s) ? 'Serves' : 'Makes'} ${s}`;
}
/** A few names, then a count, so a long list of optional fillings stays short. */
const some = (names: string[]) => new Intl.ListFormat('en').format([...names.slice(0, 4), ...(names.length > 4 ? [`${names.length - 4} more`] : [])]);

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
            {recipe.country && <a href={`/search?cuisine=${encodeURIComponent(recipe.country)}`}>{recipe.country}</a>}
            {recipe.category && <a href={`/search?category=${encodeURIComponent(recipe.category)}`}>{recipe.category}</a>}
          </p>
          <h1 tabIndex={-1}>{recipe.name}</h1>
          {(recipe.serves || recipe.time || recipe.difficulty || recipe.diet) && (
            <ul class="facts" aria-label="At a glance">
              {recipe.serves && <li>{servesText(recipe.serves)}</li>}
              {recipe.time && <li>{recipe.time}</li>}
              {recipe.difficulty && <li>{LEVELS[recipe.difficulty - 1]}</li>}
              {recipe.diet?.map((d) => <li key={d}>{d}</li>)}
            </ul>
          )}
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
              const part = i.group !== recipe.ingredients[n - 1]?.group && (i.group ?? 'Also');
              return <Fragment key={n}>{part && <li class="part"><h3>{part}</h3></li>}<li class={mark ? 'has' : ''}><span>{i.name}{mark && <span class="tick"><Check size={16} /><span class="sr">you have this</span></span>}</span><span class="measure">{i.measure}</span></li></Fragment>;
            })}
          </ul>
        </section>
        <section class="method">
          <h2>Method</h2>
          {recipe.unused && <p class="gap">The original recipe doesn't say what to do with {some(recipe.unused.map((u) => u.replace(/\s*\(.*?\)|,.*$/g, '').toLowerCase()))}.{recipe.video ? ' The video may show it.' : ''}</p>}
          {recipe.steps ? <Steps steps={recipe.steps} /> : <FromWikibooks recipe={recipe} />}
          <p class="links">
            {recipe.video && <a href={recipe.video} target="_blank" rel="noopener noreferrer">Watch the video</a>}
            {recipe.steps && recipe.source && <a href={recipe.source} target="_blank" rel="noopener noreferrer">Original at {host(recipe.source)}</a>}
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
