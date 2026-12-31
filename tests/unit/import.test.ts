import { describe, expect, it } from 'vitest';
import { importRecipe, onRequestGet } from '../../functions/api/import.ts';
import { parseRecipe, publicUrl, robotsAllow, splitIngredient } from '../../src/lib/import.ts';

const page = (data: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify({ '@type': 'WebSite' })}</script><script data-x type="application/ld+json">${JSON.stringify(data)}</script></head></html>`;
const recipe = {
  '@type': ['Recipe', 'NewsArticle'], name: 'Mac &amp; Cheese', recipeYield: ['4', '4 servings'], recipeCuisine: 'American',
  image: [{ '@type': 'ImageObject', url: 'https://img.example.com/a.jpg' }], recipeIngredient: ['1 1/2 cups milk', '<b>Salt</b>'],
  recipeInstructions: [{ '@type': 'HowToSection', name: 'Sauce', itemListElement: [{ '@type': 'HowToStep', text: 'Warm the milk.' }] }, { '@type': 'HowToStep', text: 'Bake &#x32;0 minutes.' }],
};

describe('addresses', () => {
  it.each(['http://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.8/a', 'https://[::1]/', 'https://2130706433/', 'https://0x7f.1/', 'https://printer.local/', 'https://metadata.google.internal/', 'https://user:pw@example.com/', 'https://example.com:8443/', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'intranet', ''])('refuses %s', (u) => expect(publicUrl(u)).toBeNull());
  it('accepts ordinary links, with or without https', () => {
    expect(publicUrl(' www.example.com/r?a=1#top ')!.href).toBe('https://www.example.com/r?a=1');
    expect(publicUrl('http://example.com/r')!.href).toBe('https://example.com/r');
  });
});

describe('robots.txt', () => {
  const txt = 'User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow: /search\nDisallow: /*?\nAllow: /search/about\n';
  it.each([['/recipes/a', true], ['/search', false], ['/search/about', true], ['/recipes/a?x=1', false]])('%s: %s', (p, want) => expect(robotsAllow(txt, p, 'GetARecipe')).toBe(want));
  it('understands rules that start with a wildcard', () => expect(robotsAllow('User-agent: *\nDisallow: */ba-syn-', '/recipes/ba-syn-tagine', 'GetARecipe')).toBe(false));
  it('follows rules written for this app over the general ones', () => {
    expect(robotsAllow(`${txt}\nUser-agent: getarecipe\nDisallow: /`, '/recipes/a', 'GetARecipe')).toBe(false);
    expect(robotsAllow('', '/a', 'GetARecipe')).toBe(true);
  });
});

describe('reading a page', () => {
  it('finds a recipe nested in a graph and cleans it', () => {
    expect(parseRecipe(page({ '@graph': [{ '@type': 'WebPage' }, recipe] }), 'https://example.com/r')).toEqual({
      name: 'Mac & Cheese', category: 'Imported', country: 'American', image: 'https://img.example.com/a.jpg', source: 'https://example.com/r', serves: '4 servings',
      ingredients: [{ name: 'milk', measure: '1 1/2 cups' }, { name: 'Salt', measure: '' }],
      steps: [{ title: 'Sauce', text: 'Warm the milk.' }, { text: 'Bake 20 minutes.' }],
    });
  });
  it('tidies badly glued notes', () => {
    const r = parseRecipe(page({ ...recipe, recipeYield: '4 serving(s)', recipeIngredient: ['6 cloves garlic (, minced (~1.5 tbsp))'] }), 'https://e.com')!;
    expect(r.ingredients).toEqual([{ measure: '6 cloves', name: 'garlic (minced (~1.5 tbsp))' }]);
    expect(r.serves).toBe('4 servings');
  });
  it('gives null when there is no full recipe', () => {
    expect(parseRecipe('<html></html>', 'https://e.com')).toBeNull();
    expect(parseRecipe('<script type="application/ld+json">{bad</script>', 'https://e.com')).toBeNull();
    expect(parseRecipe(page({ ...recipe, recipeInstructions: [] }), 'https://e.com')).toBeNull();
  });
  it('drops images that are not https', () => expect(parseRecipe(page({ ...recipe, image: 'javascript:alert(1)' }), 'https://e.com')!.image).toBe(''));
  it.each([['2 tbsp. olive oil, divided', '2 tbsp.', 'olive oil, divided'], ['1 (14-oz.) can chickpeas', '1 (14-oz.) can', 'chickpeas'], ['2–3 garlic cloves', '2–3', 'garlic cloves'], ['½ cup of sugar', '½ cup', 'sugar'], ['Kosher salt', '', 'Kosher salt'], ['600g/ 1.2lb chicken thigh', '600g/ 1.2lb', 'chicken thigh'], ['3 large eggs', '3', 'large eggs']])('%s', (line, measure, name) => expect(splitIngredient(line)).toEqual({ measure, name }));
});

describe('fetching', () => {
  const html = (body: string, init: ResponseInit = {}) => new Response(body, { headers: { 'content-type': 'text/html' }, ...init });
  const web = (pages: Record<string, () => Response>) => { const seen: string[] = []; return { seen, get: (async (u: string) => { seen.push(u); return pages[u]?.() ?? new Response('', { status: 404 }); }) as unknown as typeof fetch }; };
  const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: { code?: string }) => e.code);
  it('reads a page', async () => {
    const r = await importRecipe('example.com/r', web({ 'https://example.com/r': () => html(page(recipe)) }).get);
    expect(r).toMatchObject({ name: 'Mac & Cheese', source: 'https://example.com/r' });
    expect(r.id).toMatch(/^i-[\da-f]{12}$/);
  });
  it('never follows a redirect to a private address', async () => {
    const w = web({ 'https://example.com/r': () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }) });
    expect(await code(importRecipe('https://example.com/r', w.get))).toBe('bad-url');
    expect(w.seen.some((u) => u.includes('169.254'))).toBe(false);
  });
  it('does not fetch a page robots.txt disallows', async () => {
    const w = web({ 'https://example.com/robots.txt': () => new Response('User-agent: *\nDisallow: /r'), 'https://example.com/r': () => html(page(recipe)) });
    expect(await code(importRecipe('https://example.com/r', w.get))).toBe('not-allowed');
    expect(w.seen).toEqual(['https://example.com/robots.txt']);
  });
  it.each([[402, 'refused'], [403, 'refused'], [404, 'missing'], [503, 'unreachable']])('HTTP %i is %s', async (status, want) => expect(await code(importRecipe('https://example.com/r', web({ 'https://example.com/r': () => html('', { status }) }).get))).toBe(want));
  it('stops at 3 MB, at endless redirects, and at files that are not pages', async () => {
    expect(await code(importRecipe('https://example.com/r', web({ 'https://example.com/r': () => html('x'.repeat(3.2e6)) }).get))).toBe('too-big');
    expect(await code(importRecipe('https://example.com/r', web({ 'https://example.com/r': () => new Response(null, { status: 301, headers: { location: '/r' } }) }).get))).toBe('unreachable');
    expect(await code(importRecipe('https://example.com/r', web({ 'https://example.com/r': () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }) }).get))).toBe('no-recipe');
  });
  it('turns away other websites', async () => {
    const res = await onRequestGet({ request: new Request('https://site.test/api/import?url=example.com', { headers: { 'Sec-Fetch-Site': 'cross-site' } }) });
    expect(res.status).toBe(403);
  });
});
