import type { Step } from './types.ts';

const LONG = 420;
const GROUP = 260;

function sentences(text: string, group: number): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    const last = out.at(-1);
    if (last !== undefined && last.length + s.length < group) out[out.length - 1] = `${last} ${s}`;
    else out.push(s);
  }
  return out;
}

/** Turns one block of instructions into steps. Drops numbering and tick boxes, never words. */
export function splitSteps(raw: string): Step[] {
  const lines = raw
    .replace(/[\u200b\ufeff▢]/g, '')
    .split(/[\r\n\u2028]+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => /[\p{L}]/u.test(l) && !/^(step\s*\d+|instructions|directions|method)\s*[:.]?$/i.test(l))
    .map((l) => l.replace(/^(step\s*\d+\s*[:.)–-]?\s*|\d+\s*[.)]\s*(?=\p{L})|\d+\s*[.)]\s+)/iu, ''))
    .map((l) => l.replace(/^\p{Ll}/u, (c) => c.toUpperCase()))
    .filter(Boolean);

  const steps: Step[] = [];
  let title: string | undefined;
  lines.forEach((line, i) => {
    const next = lines[i + 1];
    const heading = next !== undefined && line.length <= 45 && !/[.!?]$/.test(line)
      && (line.endsWith(':') || (!/\d/.test(line) && next.length > 60));
    if (heading) {
      if (title) steps.push({ text: title });
      title = line.replace(/:$/, '');
      return;
    }
    for (const text of line.length > (lines.length === 1 ? 120 : LONG) ? sentences(line, lines.length === 1 ? 90 : GROUP) : [line]) {
      steps.push(title ? { title, text } : { text });
      title = undefined;
    }
  });
  if (title) steps.push({ text: title });
  return steps;
}

export interface TimerHint { label: string; seconds: number }

const NUM = String.raw`(?:\d+\s+\d\/\d|\d+\s*[½¼¾]|\d+(?:\.\d+)?|[½¼¾]|half an|an)`;
const TIME = new RegExp(String.raw`(?<![\w./])(${NUM})(?:\s*(?:-|–|—|to)\s*${NUM})?[\s-]*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?)\b)?`, 'gi');

export function parseNumber(s: string): number {
  const t = s.trim().toLowerCase();
  if (t === 'an') return 1;
  if (t === 'half an') return 0.5;
  const vulgar: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  let total = 0;
  for (const part of t.replace(/[½¼¾⅓⅔⅛]/g, (c) => ` ${c}`).trim().split(/\s+/)) {
    const [a, b] = part.split('/');
    total += vulgar[part] ?? (b ? Number(a) / Number(b) : Number(a));
  }
  return total;
}

/** Times mentioned in a step. For "10-15 minutes" the timer uses the shorter one, so you check early. */
export function findTimers(text: string): TimerHint[] {
  const out: TimerHint[] = [];
  for (const m of text.matchAll(TIME)) {
    const unit = m[2]!.toLowerCase();
    const size = unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1;
    const seconds = Math.round(parseNumber(m[1]!) * size + (size === 3600 && m[3] ? Number(m[3]) * 60 : 0));
    if (seconds >= 5 && seconds <= 12 * 3600 && !out.some((t) => t.seconds === seconds)) out.push({ label: m[0].trim(), seconds });
  }
  return out;
}
