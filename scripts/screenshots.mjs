// Takes a picture of every page at desktop and phone size. Needs the site running: npm run build && npm run preview
//   npm run screenshots [-- <address> [<folder>]]
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:8788', out = process.argv[3] ?? 'screenshots';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const state = { v: 1, pantry: ['egg', 'potato', 'milk', 'onion'], staples: true, saved: ['w122650', 'w6470', 'w141255'], imported: [], week: [['w122650'], ['w6470'], [], ['w141255', 'w96869'], [], [], []], ticked: ['milk'], list: [['Papa Turmada', 'Milk', '½ cup'], ['Papa Turmada', 'Potatoes', '6'], ['Borscht', 'Potatoes', '1½ cups'], ['Borscht', 'Beets', '1 cup'], ['Papa Turmada', 'Mozzarella cheese', '1 cup'], ['Borscht', 'Sour cream', ''], ['Kedgeree', 'Smoked haddock', '500 g']].map(([label, name, measure]) => ({ source: `recipe:${label}`, label, name, measure })) };
const pages = [['home', '/', false], ['home-filled', '/', true], ['cook-with', '/cook-with', true], ['search', '/search?q=noodle', false], ['recipe', '/recipe/w122650', true], ['nothing', '/search?q=zzzz', false], ['saved', '/saved', true], ['week', '/week', true], ['list', '/list', true], ['parts', '/recipe/w96869', true], ['credits', '/credits', false], ['cook', '/cook/w122650', true]];
await Promise.all([['desktop', { width: 1360, height: 850 }], ['phone', { width: 390, height: 844 }]].map(async ([size, viewport]) => {
  for (const [name, path, filled] of pages) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce', isMobile: size === 'phone', hasTouch: size === 'phone' });
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && console.log(`${name} ${size}: ${m.text()}`));
    page.on('pageerror', (e) => console.log(`${name} ${size}: ${e.message}`));
    if (filled) await page.addInitScript((s) => localStorage.setItem('get-a-recipe', s), JSON.stringify(state));
    await page.goto(base + path, { waitUntil: 'networkidle' });
    // Compared with the real screen: a phone browser quietly zooms out to fit content that is too wide.
    const [wide, who] = await page.evaluate((w) => [document.documentElement.scrollWidth - w, [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.className || e.tagName)], viewport.width);
    if (wide > 0) console.log(`${name} ${size}: ${wide}px wider than the screen`, who);
    if (name === 'cook') { await page.getByRole('button', { name: /^Start/ }).first().click(); }
    await page.screenshot({ path: `${out}/${name}-${size}.png` });
    if (['home', 'recipe', 'parts'].includes(name)) await page.screenshot({ path: `${out}/${name}-full-${size}.png`, fullPage: true });
    await context.close();
  }
}));
await browser.close();
