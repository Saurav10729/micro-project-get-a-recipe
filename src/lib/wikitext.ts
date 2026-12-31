import { decode, splitIngredient } from './import.ts';
import type { Ingredient, Step } from './types.ts';

const temperature = (n: number, unit: string) => {
  const five = (x: number) => Math.round(x / 5) * 5;
  return /^f/i.test(unit) ? `${n}°F (${five((n - 32) / 1.8)}°C)` : /^c/i.test(unit) ? `${n}°C (${five(n * 1.8 + 32)}°F)` : `gas mark ${n}`;
};

/** The few templates that stand for words. Any other template is decoration or a notice, and is left out. */
function template(body: string): string {
  const [name = '', ...rest] = body.split('|').map((s) => s.trim());
  const args = rest.filter((a) => !/^[a-z]+\s*=/i.test(a)), first = args[0] ?? '';
  switch (name.toLowerCase()) {
    case 'convert': {
      const range = /^(-|–|to|and|x)$/.test(args[1] ?? '');
      const unit = args[range ? 3 : 1] ?? '';
      if (/^[fc]$/i.test(unit)) return range ? `${first}–${temperature(Number(args[2]), unit)}` : temperature(Number(first), unit);
      return `${first}${range ? `–${args[2]}` : ''} ${unit === 'in' ? 'inch' : unit.replace(/^USoz$/, 'fl oz')}`;
    }
    case '#invoke:temperature': return temperature(Number(args[1]), first);
    case 'cups': return `${first} cups`;
    case 'frac': case 'fraction': return args.length > 2 ? `${first} ${args[1]}/${args[2]}` : args.join('/');
    case 'lang': return args[1] ?? '';
    case 'cb': case 'w': case 'wp': case 'cookwork': return args.at(-1) ?? '';
    case '!': return '|';
    default: return '';
  }
}

/** Wikitext without its markup. Line breaks, list marks and headings stay, since they carry the structure. */
export function plain(source: string): string {
  let s = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/gi, '').replace(/<(ref|gallery|math|timeline)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  for (let i = 0; i < 8 && /\{\{[^{}]*\}\}/.test(s); i++) s = s.replace(/\{\{([^{}]*)\}\}/g, (_, b: string) => template(b));
  return decode(s
    .replace(/\[\[(?:File|Image|Category):(?:[^[\]]|\[\[[^[\]]*\]\]|\[[^[\]]*\])*\]\]/gi, '')
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, (_, to: string, label: string) => label || to.replace(/^.*:/, ''))
    .replace(/\[\[([^\]]*)\]\]/g, (_, to: string) => to.replace(/^:?(?:[\w ]+:)+/, '').replace(/#.*/, '').replace(/_/g, ' '))
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, '$1').replace(/\[https?:\/\/[^\]]*\]/g, '')
    .replace(/^'''([^'\n]+?):?'''\s*:?\s*$/gm, '===$1===')
    .replace(/'{2,}/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/?[a-z][^>]*>/gi, '').replace(/__[A-Z]+__/g, ''))
    .replace(/[\u00a0\u2009\u200b]/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ +([,.;)])/g, '$1').replace(/\(\s*\)/g, '');
}

/** The page cut at its main headings. The part before the first one is under "". */
export function sections(source: string): Map<string, string> {
  const out = new Map<string, string>();
  const parts = source.split(/^==\s*([^=\n][^\n]*?)\s*==[^\S\n]*$/m);
  out.set('', parts[0] ?? '');
  for (let i = 1; i < parts.length; i += 2) {
    const name = plain(parts[i]!).toLowerCase().trim();
    out.set(name, `${out.get(name) ?? ''}\n${parts[i + 1] ?? ''}`);
  }
  return out;
}

const HEADING = /^={3,}\s*(.+?)\s*={3,}$/;
const upper = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

function item(line: string, group?: string): Ingredient {
  const s = line.replace(/^((?:[\d½¼¾⅓⅔⅛⁄/.\s–-]|to)+)\s*ea(?:ch|\.)?\s+/i, '$1 ').replace(/[.;,]\s*$/, '').trim();
  const { name, measure } = splitIngredient(s);
  return { name: upper(name.trim()), measure: measure.trim(), ...(group ? { group } : {}) };
}

function table(text: string, group?: string): Ingredient[] {
  const heads: string[] = [], out: Ingredient[] = [];
  let g = group;
  for (const row of text.replace(/^\{\|.*$/m, '').replace(/^\|\}.*$/m, '').split(/^\|-.*$/m)) {
    const cells: string[] = [];
    let wide = false;
    for (const line of row.split('\n').map((l) => l.trim())) {
      if (line.startsWith('!')) { heads.push(...line.slice(1).split('!!').map((h) => h.replace(/^[^|]*=[^|]*\|/, '').trim().toLowerCase())); continue; }
      if (!line.startsWith('|') || line.startsWith('|+')) continue;
      for (const c of line.slice(1).split('||')) { wide ||= /colspan/i.test(c); cells.push(c.replace(/^[^|]*=[^|]*\|/, '').trim()); }
    }
    const name = cells[0];
    if (!name || /^(sub)?total\b/i.test(name)) continue;
    if (wide || cells.length === 1) { g = name; continue; }
    const amounts = cells.slice(1).map((c) => c.replace(/\s*\bea(ch|\.)?(?=\s|$)/i, '')).filter((c, i) => c && !/%/.test(c) && !/baker|percent|note|%/.test(heads[i + 1] ?? ''));
    out.push({ name: upper(name), measure: amounts.length > 1 ? `${amounts[0]} (${amounts.slice(1).join(', ')})` : amounts[0] ?? '', ...(g ? { group: g } : {}) });
  }
  return out;
}

export function ingredientsOf(source: string): Ingredient[] {
  const out: Ingredient[] = [];
  let group: string | undefined;
  const text = plain(source).replace(/^\{\|[\s\S]*?^\|\}/gm, (t) => { out.push(...table(t, group)); return ''; });
  for (const line of text.split('\n').map((l) => l.trim())) {
    const h = HEADING.exec(line);
    if (h) { group = h[1]!.replace(/:$/, ''); continue; }
    if (/^;/.test(line)) { group = line.slice(1).replace(/:.*$/, '').trim(); continue; }
    const m = /^[*#:]+\s*(.+)$/.exec(line);
    if (m && /:$/.test(m[1]!)) group = m[1]!.slice(0, -1);
    else if (m && /\p{L}/u.test(m[1]!)) out.push(item(m[1]!, group));
    else if (!m && /^[^.]{3,50}:$/.test(line) && !/^(serves|makes|yields?|for \d)/i.test(line)) group = line.slice(0, -1);
  }
  return out;
}

const LONG = 420;
function pieces(text: string): string[] {
  if (text.length <= LONG) return [text];
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    if (out.length && out.at(-1)!.length + s.length < 280) out[out.length - 1] += ` ${s}`;
    else out.push(s);
  }
  return out;
}

export function stepsOfPage(source: string): Step[] {
  const items: { title?: string; text: string }[] = [];
  let title: string | undefined;
  for (const line of plain(source).replace(/^\{\|[\s\S]*?^\|\}/gm, '').split('\n').map((l) => l.trim())) {
    const h = HEADING.exec(line);
    if (h) { title = h[1]!.replace(/:$/, ''); continue; }
    const [, mark = '', raw = ''] = /^([*#:;]*)\s*(.*)$/.exec(line)!;
    const text = raw.replace(/^(step\s*)?\d+[.)]\s+/i, '').trim();
    if (!/\p{L}/u.test(text) || /^(main (recipe|article)s?|see also):/i.test(text)) continue;
    // "#*" and "##" lines are details of the step above them.
    if (mark.length > 1 && items.length && !title) { const last = items.at(-1)!; last.text += `${/[.:!?]$/.test(last.text) ? '' : '.'} ${upper(text)}`; continue; }
    items.push({ ...(title ? { title } : {}), text: upper(text) });
    title = undefined;
  }
  return items.flatMap(({ title: t, text }) => pieces(text).map((x, i) => (t && !i ? { title: t, text: x } : { text: x })));
}

export function notesOf(source: string): string[] {
  return plain(source).replace(/^\{\|[\s\S]*?^\|\}/gm, '').split('\n').map((l) => l.replace(/^[*#:;\s]+/, '').trim())
    .filter((l) => l.length > 12 && !HEADING.test(l) && !l.startsWith('|')).map((l) => upper(l.slice(0, 600))).slice(0, 12);
}

/** The first sentences of the introduction, enough to say what an unfamiliar dish is. */
export function introOf(lead: string): string {
  const p = plain(lead).split('\n').map((l) => l.trim()).find((l) => /^[\p{L}"“(]/u.test(l) && l.length > 50 && !l.endsWith(':'));
  let out = '';
  for (const s of p?.split(/(?<=[.!?])\s+(?=[A-Z])/) ?? []) { if (out && out.length + s.length > 260) break; out += `${out ? ' ' : ''}${s}`; }
  return out.length > 420 ? '' : out;
}

/** The box at the top of a recipe page: servings, time, difficulty. */
export function summaryOf(source: string): Record<string, string> {
  const start = source.search(/\{\{\s*recipe ?summary/i), out: Record<string, string> = {};
  if (start < 0) return out;
  for (const m of source.slice(start, start + 1500).split(/\n\s*\}\}/)[0]!.matchAll(/\|\s*(servings|yield|time|difficulty)\s*=[^\S\n]*([^\n]*)/gi)) out[m[1]!.toLowerCase()] ??= plain(m[2]!.replace(/<br\s*\/?>/gi, ', ')).split('|')[0]!.replace(/\}+$/, '').replace(/^=\s*/, '').replace(/([a-z])(?=[A-Z][a-z]+( time)?:)/g, '$1, ').replace(/:(?=\S)/g, ': ').trim().replace(/^[a-z]/, (c) => c.toUpperCase());
  return out;
}
