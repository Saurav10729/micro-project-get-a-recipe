import { useEffect, useRef, useState } from 'preact/hooks';
import { Bell, Close, Left, Right } from '../icons.tsx';
import { blockOf, useDetails } from '../lib/catalog.ts';
import { navigate } from '../lib/router.ts';
import { findTimers } from '../lib/steps.ts';
import { startTimer } from '../lib/timers.ts';
import type { Recipe, Step } from '../lib/types.ts';
import { LoadFailed, Sheet } from '../ui.tsx';

/** Keeps the screen on while cooking, where the browser can. Asked for again after switching away and back. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
      try { const l = await navigator.wakeLock.request('screen'); if (gone) void l.release(); else lock = l; } catch { /* low battery or not allowed */ }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}

function Cooking({ recipe, steps }: { recipe: Recipe; steps: Step[] }) {
  const [at, setAt] = useState(0);
  const [back, setBack] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [list, setList] = useState(false);
  const text = useRef<HTMLDivElement>(null);
  const step = steps[at]!, last = at === steps.length - 1;
  const exit = () => navigate(`/recipe/${recipe.id}`, true);
  const move = (by: number) => { setBack(by < 0); setAt((now) => Math.min(steps.length - 1, Math.max(0, now + by))); text.current?.scrollTo(0, 0); };
  useAwake();
  useEffect(() => {
    if (list) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); else if (e.key === 'Escape') exit(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [list]);
  return (
    <div class={`cook ${blockOf(recipe)}`}
      onTouchStart={(e) => { const t = e.touches[0]!; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
      onTouchEnd={(e) => {
        const from = touch.current, t = e.changedTouches[0]!;
        touch.current = null;
        if (!from || list) return;
        const x = t.clientX - from.x, y = t.clientY - from.y;
        if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) move(x < 0 ? 1 : -1);
      }}>
      <header>
        <h1 tabIndex={-1}>{recipe.name}</h1>
        <button type="button" class="btn btn-cream" onClick={() => setList(true)}>Ingredients</button>
        <button type="button" class="icon-btn" aria-label="Stop cooking" onClick={exit}><Close size={28} /></button>
      </header>
      <div class="cook-step" ref={text} aria-live="polite" tabIndex={0} role="group" aria-label="Current step">
        <div class={`cook-page ${back ? 'from-left' : ''}`} key={at}>
          <p class="cook-count">Step {at + 1} of {steps.length}{step.title && `: ${step.title}`}</p>
          <p class={`cook-text ${step.text.length > 240 ? 'long' : step.text.length > 110 ? 'mid' : ''}`}>{step.text}</p>
        </div>
      </div>
      <div class="cook-timers">{findTimers(step.text).map((t) => <button type="button" class="btn btn-lemon" key={t.seconds} onClick={() => startTimer(`${recipe.name}, step ${at + 1}`, t.seconds)}><Bell />Start {t.label}</button>)}</div>
      <div class="cook-progress" aria-hidden="true"><span style={{ transform: `scaleX(${(at + 1) / steps.length})` }} /></div>
      <footer>
        <button type="button" class="btn btn-cream btn-big" disabled={at === 0} onClick={() => move(-1)}><Left />Back</button>
        {last ? <button type="button" class="btn btn-ink btn-big" onClick={exit}>Done, let's eat</button> : <button type="button" class="btn btn-ink btn-big" onClick={() => move(1)}>Next<Right /></button>}
      </footer>
      {list && <Sheet title="Ingredients" close={() => setList(false)}><ul class="ingredients-list">{recipe.ingredients.map((i, n) => <li key={n}><span>{i.name}</span><span class="measure">{i.measure}</span></li>)}</ul></Sheet>}
    </div>
  );
}

export function Cook({ recipe }: { recipe: Recipe }) {
  const all = useDetails();
  const steps = recipe.steps ?? (all.status === 'ready' ? all.data[recipe.id]?.steps : undefined);
  if (steps?.length) return <Cooking recipe={recipe} steps={steps} />;
  if (!recipe.steps && all.status === 'failed') return <LoadFailed retry={all.retry} />;
  return <p class="loading" role="status">Loading the steps…</p>;
}
