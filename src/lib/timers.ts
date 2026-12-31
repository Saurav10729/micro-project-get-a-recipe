import { useEffect, useState } from 'preact/hooks';

/** Kitchen timers. They belong to the site, not to a page, so they keep running while you look around. */
export interface Timer { id: number; label: string; ends: number; rang: boolean }

let timers: Timer[] = [];
let next = 1;
let audio: AudioContext | undefined;
let clock: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function beep() {
  if (!audio) return;
  for (const at of [0, 0.22, 0.44]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.2);
  }
}

function tick() {
  const now = Date.now();
  for (const t of timers) {
    const over = now - t.ends;
    // Rings every two seconds for the first half minute, then stays on screen quietly.
    if (over >= 0 && over < 30_000 && (!t.rang || Math.floor(over / 2000) !== Math.floor((over - 500) / 2000))) beep();
    if (over >= 0) t.rang = true;
  }
  listeners.forEach((l) => l());
}

function set(list: Timer[]) {
  timers = list;
  if (timers.length && !clock) clock = setInterval(tick, 500);
  if (!timers.length && clock) { clearInterval(clock); clock = undefined; }
  listeners.forEach((l) => l());
}

export function startTimer(label: string, seconds: number) {
  // Browsers only allow sound that starts from a click, and this runs on one.
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* the timer still shows on screen */ }
  set([...timers, { id: next++, label, ends: Date.now() + seconds * 1000, rang: false }]);
}
export const stopTimer = (id: number) => set(timers.filter((t) => t.id !== id));

export function useTimers(): Timer[] {
  const [, redraw] = useState(0);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return timers;
}

export function clockText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
