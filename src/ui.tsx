import type { ComponentChildren } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { Close, Heart, HeartFull } from './icons.tsx';
import { blockOf } from './lib/catalog.ts';
import { ingredientNames, keyOf, type Match } from './lib/match.ts';
import { addToPantry, removeFromPantry, toggleSaved, useStore } from './lib/store.ts';
import { clockText, stopTimer, useTimers } from './lib/timers.ts';
import type { Recipe } from './lib/types.ts';

/** A food photo. If the large one is refused, the small one is used. If that can't load either, the first letter of the dish stands in for it. */
export function Photo({ recipe, big = false, eager = false }: { recipe: Recipe; big?: boolean; eager?: boolean }) {
  const [bad, setBad] = useState<string[]>([]);
  const small = recipe.small ?? recipe.image, src = [big ? recipe.image : small, small].find((u) => u && !bad.includes(u));
  if (!src) return <span class="photo photo-none" aria-hidden="true">{recipe.name[0]}</span>;
  // Small photos fade in once loaded. The big one shows its small copy underneath meanwhile, so it never starts blank.
  const wait = (el: HTMLImageElement | null) => { if (el && !big && !el.complete) el.classList.add('wait'); };
  return <img ref={wait} class="photo" src={src} style={big ? { backgroundImage: `url("${small.replace(/["\\\s]/g, encodeURIComponent)}")` } : undefined} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerpolicy={recipe.small ? undefined : 'no-referrer'}
    onLoad={(e) => e.currentTarget.classList.remove('wait')} onError={() => setBad((b) => [...b, src])} />;
}

export function SaveButton({ recipe, wide = false }: { recipe: Recipe; wide?: boolean }) {
  const on = useStore().saved.includes(recipe.id);
  return (
    <button type="button" class={wide ? 'heart btn btn-cream' : 'heart save'} aria-pressed={on} aria-label={wide ? undefined : `Save ${recipe.name}`} onClick={() => toggleSaved(recipe.id)}>
      {on ? <HeartFull /> : <Heart />}{wide && (on ? 'Saved' : 'Save')}
    </button>
  );
}

export function Card({ recipe, match }: { recipe: Recipe; match?: Match }) {
  const missing = match?.missing ?? [];
  return (
    <li class={`card ${blockOf(recipe)}`}>
      <a href={`/recipe/${encodeURIComponent(recipe.id)}`}>
        <Photo recipe={recipe} />
        <div class="card-body">
          <h3>{recipe.name}</h3>
          <p class="card-about">{[recipe.country, recipe.category].filter(Boolean).join(', ')}</p>
          {match && (
            <p class="card-match">
              <strong>Have {match.have} of {match.total}</strong>
              <span>{missing.length ? `Need ${missing.slice(0, 3).join(', ').toLowerCase()}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}` : 'You have everything'}</span>
            </p>
          )}
        </div>
      </a>
      <SaveButton recipe={recipe} />
    </li>
  );
}

/** Ingredient chips with a text box. Enter, comma or a suggestion adds one. */
export function PantryInput({ recipes, autoFocus = false }: { recipes: Recipe[]; autoFocus?: boolean }) {
  const { pantry } = useStore();
  const [text, setText] = useState('');
  const [at, setAt] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const names = useMemo(() => ingredientNames(recipes), [recipes]);
  const q = text.trim().toLowerCase();
  const have = new Set(pantry.map(keyOf));
  const options = q ? [...names.filter((n) => n.startsWith(q)), ...names.filter((n) => !n.startsWith(q) && n.includes(` ${q}`))].filter((n) => !have.has(keyOf(n))).slice(0, 6) : [];
  const add = (v: string) => { v.split(',').forEach(addToPantry); setText(''); setAt(-1); input.current?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' && options.length) { e.preventDefault(); setAt((at + 1) % options.length); }
    else if (e.key === 'ArrowUp' && options.length) { e.preventDefault(); setAt((at <= 0 ? options.length : at) - 1); }
    else if (e.key === 'Escape') { setText(''); setAt(-1); }
    else if ((e.key === 'Enter' && q) || e.key === ',') { e.preventDefault(); if (q) add(options[at] ?? text); }
    else if (e.key === 'Backspace' && !text && pantry.length) removeFromPantry(pantry.at(-1)!);
  };
  return (
    <div class="pantry" onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}>
      {pantry.map((p) => (
        <button type="button" class="chip chip-on" key={p} onClick={() => { removeFromPantry(p); input.current?.focus(); }} aria-label={`Remove ${p}`}>{p}<Close size={16} /></button>
      ))}
      <div class="combo">
        <input ref={input} value={text} autoFocus={autoFocus} placeholder={pantry.length ? 'Add another' : 'Type an ingredient'} aria-label="Add an ingredient you have"
          role="combobox" aria-expanded={options.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
          autocomplete="off" autocapitalize="none" enterkeyhint="done" onInput={(e) => { setText(e.currentTarget.value); setAt(-1); }} onKeyDown={key} onBlur={() => setAt(-1)} />
        {options.length > 0 && (
          <ul class="options" id={id} role="listbox" aria-label="Suggestions">
            {options.map((o, i) => <li key={o} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); add(o); }}>{o}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

export function Message({ title, children }: { title: string; children?: ComponentChildren }) {
  return <div class="message"><h2>{title}</h2>{children}</div>;
}

export function LoadFailed({ retry }: { retry: () => void }) {
  return <Message title="The recipes didn't load"><p>Check your connection, then try again.</p><button type="button" class="btn btn-ink" onClick={retry}>Try again</button></Message>;
}

/** A dialog that slides in and out. The browser keeps the keyboard inside it. */
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ComponentChildren | ((leave: () => void) => ComponentChildren) }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>('input')?.focus();
    return () => from?.focus?.({ preventScroll: true });
  }, []);
  const leave = () => {
    const el = ref.current;
    if (!el || el.classList.contains('leaving')) return;
    el.classList.add('leaving');
    void Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(close);
  };
  return (
    <dialog ref={ref} class="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); leave(); }} onClose={close} onClick={(e) => { if (e.target === e.currentTarget) leave(); }}>
      <div class="sheet-body">
        <header><h2 id={id}>{title}</h2><button type="button" class="icon-btn" aria-label="Close" onClick={leave}><Close /></button></header>
        {typeof children === 'function' ? children(leave) : children}
      </div>
    </dialog>
  );
}

export function Timers() {
  const timers = useTimers();
  if (!timers.length) return null;
  return (
    <ul class="timers" aria-label="Timers">
      {timers.map((t) => {
        const left = t.ends - Date.now();
        return (
          <li key={t.id} class={left <= 0 ? 'ringing' : ''}>
            <span><strong role="timer">{clockText(left)}</strong><span class="timer-label">{t.label}</span></span>
            {left <= 0 && <span class="sr" role="alert">Time's up: {t.label}</span>}
            <button type="button" class="btn btn-ink" onClick={() => stopTimer(t.id)}>{left <= 0 ? 'Stop' : 'Cancel'}</button>
          </li>
        );
      })}
    </ul>
  );
}
