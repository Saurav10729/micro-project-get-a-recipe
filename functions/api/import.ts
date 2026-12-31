import { idFor, parseRecipe, publicUrl, robotsAllow, type ImportError } from '../../src/lib/import.ts';

const AGENT = 'GetARecipe';
const HEADERS = { 'User-Agent': `Mozilla/5.0 (compatible; ${AGENT}/2.0; reads one recipe page when a person asks)`, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en' };
const MAX = 3 * 1024 * 1024;
const STATUS: Record<ImportError, number> = { 'bad-url': 400, 'not-allowed': 403, refused: 502, missing: 404, 'no-recipe': 422, 'too-big': 413, unreachable: 504 };

class Stop extends Error {
  code: ImportError;
  constructor(code: ImportError) { super(code); this.code = code; }
}

async function read(res: Response, max: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let size = 0, out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    if (size > max) { await reader.cancel(); throw new Stop('too-big'); }
    out += decoder.decode(value, { stream: true });
  }
}

async function checkRobots(url: URL, get: typeof fetch, signal: AbortSignal) {
  const res = await get(`${url.origin}/robots.txt`, { headers: HEADERS, signal, redirect: 'follow' });
  if (res.status >= 500) throw new Stop('unreachable');
  if (!res.ok) { await res.body?.cancel(); return; }
  if (!robotsAllow(await read(res, 512 * 1024), url.pathname + url.search, AGENT)) throw new Stop('not-allowed');
}

/** Fetches one recipe page. Every redirect is checked again as if it were a new address. */
export async function importRecipe(input: string, get: typeof fetch = fetch, signal = AbortSignal.timeout(8000)) {
  let url = publicUrl(input);
  for (let hop = 0; hop < 5; hop++) {
    if (!url) throw new Stop('bad-url');
    await checkRobots(url, get, signal);
    const res = await get(url.href, { headers: HEADERS, signal, redirect: 'manual' });
    const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (to) { await res.body?.cancel(); url = publicUrl(new URL(to, url).href); continue; }
    if (!res.ok) { await res.body?.cancel(); throw new Stop([404, 410].includes(res.status) ? 'missing' : res.status >= 500 ? 'unreachable' : 'refused'); }
    if (!/html/i.test(res.headers.get('content-type') ?? '')) { await res.body?.cancel(); throw new Stop('no-recipe'); }
    const recipe = parseRecipe(await read(res, MAX), url.href);
    if (!recipe) throw new Stop('no-recipe');
    return { id: await idFor(url.origin + url.pathname), ...recipe };
  }
  throw new Stop('unreachable');
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function onRequestGet({ request }: { request: Request }): Promise<Response> {
  // Only this site's own pages may use it, so it can't serve as someone else's fetcher from their web page.
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return json({ error: 'not-allowed' }, 403);
  const input = new URL(request.url).searchParams.get('url') ?? '';
  try {
    if (!input || input.length > 2000) throw new Stop('bad-url');
    return json(await importRecipe(input));
  } catch (e) {
    const code = e instanceof Stop ? e.code : 'unreachable';
    return json({ error: code }, STATUS[code]);
  }
}
