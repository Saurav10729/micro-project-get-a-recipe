import { useState } from 'preact/hooks';
import { Close, Plus } from '../icons.tsx';
import { covers, keyOf } from '../lib/match.ts';
import { mergeList, type Line } from '../lib/shopping.ts';
import { smoothly } from '../lib/router.ts';
import { addItem, removeLines, toggleTick, useStore } from '../lib/store.ts';
import { Message } from '../ui.tsx';

export function Shopping() {
  const { list, ticked, pantry, staples } = useStore();
  const [text, setText] = useState('');
  const [copied, setCopied] = useState('');
  const lines = mergeList(list);
  const todo = lines.filter((l) => !ticked.includes(l.key)), done = lines.filter((l) => ticked.includes(l.key));
  const kitchen = pantry.map(keyOf);
  const copy = async () => {
    try { await navigator.clipboard.writeText(todo.map((l) => (l.amount ? `${l.name}: ${l.amount}` : l.name)).join('\n')); setCopied('Copied'); } catch { setCopied("Couldn't copy"); }
    setTimeout(() => setCopied(''), 2500);
  };
  const row = (l: Line) => (
    <li key={l.key} class={ticked.includes(l.key) ? 'done' : ''} style={{ viewTransitionName: `line-${l.key.replace(/[^a-z]/g, '-')}` }}>
      <label>
        <input type="checkbox" checked={ticked.includes(l.key)} onChange={() => smoothly(() => toggleTick(l.key))} />
        <span class="line"><span class="line-name">{l.name}</span>{l.from.length > 0 && <span class="line-from">{l.from.join(', ')}</span>}{kitchen.some((k) => covers(k, l.key)) && <span class="line-from"><strong>In your kitchen already</strong></span>}</span>
        <span class="measure">{l.amount}</span>
      </label>
      <button type="button" class="icon-btn" aria-label={`Remove ${l.name}`} onClick={() => smoothly(() => removeLines([l.key]))}><Close /></button>
    </li>
  );
  return (
    <div class="results">
      <div class="results-top mint">
        <h1 tabIndex={-1}>Shopping list</h1>
        <form class="field" onSubmit={(e) => { e.preventDefault(); addItem(text); setText(''); }}>
          <Plus /><input value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Add anything else" aria-label="Add an item" autocomplete="off" enterkeyhint="done" /><button class="btn btn-ink">Add</button>
        </form>
      </div>
      {lines.length === 0 ? (
        <Message title="Your list is empty"><p>Add ingredients from a recipe, or plan a week and shop it in one go.</p><a class="btn btn-ink" href="/week">Plan a week</a></Message>
      ) : (
        <>
          <div class="bar">
            <p role="status">{todo.length ? `${todo.length} to buy` : 'All done'}{copied && `. ${copied}.`}</p>
            {todo.length > 0 && <button type="button" class="btn btn-cream" onClick={copy}>Copy list</button>}
            <button type="button" class="btn btn-cream" onClick={() => { if (confirm('Clear the whole shopping list?')) removeLines(lines.map((l) => l.key)); }}>Clear all</button>
          </div>
          <ul class="shop">{todo.map(row)}</ul>
          {done.length > 0 && <><div class="bar"><h2>In the basket</h2><button type="button" class="btn btn-cream" onClick={() => smoothly(() => removeLines(done.map((l) => l.key)))}>Remove these</button></div><ul class="shop">{done.map(row)}</ul></>}
          {staples && <p class="note">Salt, pepper, oil and water from recipes are left out, because you said you always have them. <a href="/cook-with">Change that</a></p>}
        </>
      )}
    </div>
  );
}
