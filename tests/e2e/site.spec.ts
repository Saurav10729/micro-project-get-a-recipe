import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
/** Photos are stubbed so tests don't depend on another site. Any console error fails the test. */
const test = base.extend<{ quiet: void }>({
  quiet: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('/api/import')) errors.push(m.text()); });
    await page.route('https://**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }));
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});
const seed = (page: Page, state: object) => page.addInitScript((s) => { if (!localStorage.getItem('get-a-recipe')) localStorage.setItem('get-a-recipe', s); }, JSON.stringify(state));
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
const imported = { id: 'i-0123456789ab', name: 'Test Lamb Curry', category: 'Imported', country: '', image: '', source: 'https://example.com/curry', serves: '4 servings', ingredients: [{ name: 'lamb', measure: '2 lb' }], steps: [{ text: 'Simmer for 2 seconds or 5 seconds.' }, { title: 'Finish', text: 'Serve.' }] };

test('find recipes from what you have, by keyboard', async ({ page }) => {
  await page.goto('/');
  const box = page.getByRole('combobox', { name: 'Add an ingredient you have' });
  await box.fill('garl');
  await expect(page.getByRole('option', { name: 'garlic', exact: true })).toBeVisible();
  await box.press('ArrowDown');
  await box.press('Enter');
  await box.pressSequentially('lamb,');
  await expect(page.getByRole('button', { name: 'Remove lamb' })).toBeVisible();
  await page.getByRole('button', { name: 'Find recipes' }).click();
  await expect(page).toHaveURL('/cook-with');
  const first = page.locator('.card').first();
  await expect(first).toContainText(/Have \d+ of \d+/);
  await expect(first).toContainText(/Need|You have everything/);
  await page.getByRole('button', { name: 'Remove lamb' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Remove garlic' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove lamb' })).toHaveCount(0);
});

test('search, filter, go back', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Know what you want?').fill('potato');
  await page.getByLabel('Know what you want?').press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('“potato”');
  await page.getByLabel('Cuisine').selectOption('Colombian');
  await page.getByRole('link', { name: /Papa Turmada/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Potato and Sausage Casserole (Papa Turmada)');
  await expect(page).toHaveTitle('Potato and Sausage Casserole (Papa Turmada) | Get A Recipe');
  await expect(page.locator('.steps li')).toHaveCount(6);
  await page.goBack();
  await expect(page.getByLabel('Cuisine')).toHaveValue('Colombian');
  await page.getByLabel('Search recipes').fill('zzzz');
  await page.getByLabel('Search recipes').press('Enter');
  await expect(page.getByText('No recipes found')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).toHaveURL('/search?q=zzzz');
});

test('save, plan a week, shop it', async ({ page }) => {
  await page.goto('/recipe/w122650');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await page.getByRole('button', { name: /^Monday/ }).click();
  await page.getByRole('link', { name: 'See your week' }).click();
  await page.getByRole('button', { name: 'Add a recipe to Tuesday' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Papa Turmada/ })).toBeVisible();
  await page.getByRole('dialog').getByLabel('Search recipes').fill('shakshuka');
  await page.getByRole('dialog').getByRole('button', { name: 'Shakshuka' }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Shop this week' }).click();
  await page.getByRole('link', { name: 'shopping list' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shopping list');
  const milk = page.locator('.shop li', { hasText: 'Milk' });
  await expect(milk).toContainText('½ cup');
  await page.getByLabel('Add an item').fill('Kitchen roll');
  await page.getByLabel('Add an item').press('Enter');
  await milk.getByRole('checkbox').check();
  await page.reload();
  await expect(page.locator('.shop .done')).toHaveCount(1);
  await expect(page.locator('.shop li', { hasText: 'Kitchen roll' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove these' }).click();
  await expect(page.locator('.shop .done')).toHaveCount(0);
});

test('cook with a timer that outlives the page', async ({ page }) => {
  await seed(page, { v: 1, imported: [imported], saved: [imported.id] });
  await page.goto(`/recipe/${imported.id}`);
  await expect(page.getByText('4 servings')).toBeVisible();
  await page.getByRole('link', { name: 'Start cooking' }).click();
  await expect(page.getByText('Step 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Start 5 seconds' }).click();
  await expect(page.getByRole('timer')).toHaveText(/0:0\d/);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Step 2 of 2: Finish')).toBeVisible();
  await page.getByRole('button', { name: 'Ingredients' }).click();
  await expect(page.getByRole('dialog')).toContainText('2 lb');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: "Done, let's eat" }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: "Time's up" })).toBeAttached({ timeout: 12_000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('import a link, see why one fails, delete it', async ({ page }) => {
  await page.route('**/api/import?*', (r) => r.fulfill(r.request().url().includes('blocked') ? { status: 502, json: { error: 'refused' } } : { json: imported }));
  await page.goto('/saved');
  const box = page.getByLabel(/Paste a link/);
  await box.fill('https://blocked.example.com');
  await box.press('Enter');
  await expect(page.getByRole('alert')).toContainText('turned the request away');
  await box.fill('https://example.com/curry');
  await box.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test Lamb Curry');
  await page.goto('/search?q=test+lamb+curry');
  await expect(page.locator('.card').first()).toContainText('Test Lamb Curry');
  page.on('dialog', (d) => d.accept());
  await page.goto(`/recipe/${imported.id}`);
  await page.getByRole('button', { name: 'Delete this import' }).click();
  await expect(page.getByText('Nothing saved yet')).toBeVisible();
});

test('import function answers with a reason', async ({ request }) => {
  const res = await request.get('/api/import?url=https://127.0.0.1/');
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({ error: 'bad-url' });
});

test('says so when recipes do not load, and recovers', async ({ page }) => {
  let down = true;
  await page.route('**/data/catalog.json', (r) => (down ? r.fulfill({ status: 200, body: 'not json' }) : r.continue()));
  await page.goto('/');
  await expect(page.getByText("The recipes didn't load")).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("What's in your kitchen?");
});

test('every step of a wordy recipe fits in cook mode', async ({ page }) => {
  await page.goto('/cook/w122650');
  for (let i = 1; i <= 6; i++) {
    await expect(page.getByText(`Step ${i} of 6`)).toBeVisible();
    expect(await page.locator('.cook-step').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    await page.keyboard.press('ArrowRight');
  }
});

test.describe('with motion on', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, reducedMotion: 'no-preference' });
  test('going back returns to the same card at the same spot', async ({ page }) => {
    await page.goto('/search?q=chicken');
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.locator('.card')).toHaveCount(48);
    const card = page.locator('.card').nth(40);
    await card.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => scrollY), name = await card.getByRole('heading').textContent();
    expect(y).toBeGreaterThan(500);
    await card.getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await page.goBack();
    await expect(page.locator('.card')).toHaveCount(48);
    await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(3);
  });
  test('quick taps are never lost while things glide', async ({ page }) => {
    await seed(page, { ...full, list: ['Rice', 'Leek', 'Lime', 'Honey'].map((name) => ({ source: 'typed', label: '', name, measure: '1' })), ticked: [] });
    await page.goto('/list');
    for (const name of ['Rice', 'Leek', 'Lime']) await page.getByRole('checkbox', { name }).click();
    await expect(page.locator('.shop .done')).toHaveCount(3);
    await page.goto('/week');
    await page.getByRole('button', { name: 'Add a recipe to Friday' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test('swipe between steps', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'touch screens only');
  await page.goto('/cook/w122650');
  await expect(page.getByText('Step 1 of 6')).toBeVisible();
  const swipe = (from: number, to: number) => page.locator('.cook-step').evaluate((el, [a, b]) => {
    const fire = (type: string, x: number) => { const t = { identifier: 1, target: el, clientX: x, clientY: 300 }; const e = new Event(type, { bubbles: true }); Object.assign(e, { touches: type === 'touchstart' ? [t] : [], changedTouches: [t] }); el.dispatchEvent(e); };
    fire('touchstart', a!); fire('touchend', b!);
  }, [from, to]);
  await swipe(300, 100);
  await expect(page.getByText('Step 2 of 6')).toBeVisible();
  await swipe(100, 300);
  await expect(page.getByText('Step 1 of 6')).toBeVisible();
});

test('the menu stays on top of the page while scrolling', async ({ page }) => {
  await seed(page, full);
  for (const path of ['/cook-with', '/saved', '/week']) {
    await page.goto(path);
    await page.locator('h1').waitFor();
    if (page.viewportSize()!.width > 720) continue;
    for (const y of [0, 150, 400]) {
      await page.evaluate((to) => scrollTo(0, to), y);
      for (const name of ['Find', 'Week']) {
        const hit = await page.getByRole('navigation').getByRole('link', { name }).evaluate((a) => { const r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
        expect(hit, `${name} on ${path} at ${y}`).toBe(true);
      }
    }
  }
});

test('a timer is visible and stoppable in cook mode on a sideways phone', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('/cook/w122650');
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('says what the original recipe leaves out', async ({ page }) => {
  await page.goto('/recipe/w223625');
  await expect(page.getByText("doesn't say what to do with cabbage and chinese cabbage")).toBeVisible();
});

test('fits every screen from a small phone to a tablet, both ways up', async ({ page }) => {
  await seed(page, full);
  const bad: string[] = [];
  for (const path of ['/', '/cook-with', '/recipe/w122650', '/cook/w122650', '/week', '/list', '/saved']) {
    await page.goto(path);
    await page.locator('h1').waitFor();
    for (const [width, height] of [[320, 568], [360, 740], [430, 932], [568, 320], [844, 390], [768, 1024], [1024, 768]] as const) {
      await page.setViewportSize({ width, height });
      bad.push(...await page.evaluate(([w, where]) => {
        const out = document.documentElement.scrollWidth > w! ? [`${where}: ${document.documentElement.scrollWidth - (w as number)}px too wide`] : [];
        for (const e of document.querySelectorAll<HTMLElement>('a.btn, button, input, select')) {
          const r = e.getBoundingClientRect();
          if (!r.width || e.closest('.options')) continue;
          if (r.right > (w as number) + 1 || r.left < -1) out.push(`${where}: “${e.innerText || e.ariaLabel}” is off the side`);
          if (Math.min(r.width, r.height) < 24) out.push(`${where}: “${e.innerText || e.ariaLabel}” is too small to tap`);
        }
        return out;
      }, [width, `${path} at ${width}x${height}`] as const));
    }
  }
  expect(bad).toEqual([]);
});

test('credits the recipe and its photo', async ({ page }) => {
  await page.goto('/recipe/w96869');
  const credit = page.locator('.credit');
  await expect(credit.getByRole('link', { name: 'the Wikibooks Cookbook' })).toHaveAttribute('href', /en\.wikibooks\.org\/wiki\/Cookbook:/);
  await expect(credit.getByRole('link', { name: 'CC BY-SA 4.0' }).first()).toHaveAttribute('href', /creativecommons\.org/);
  await expect(credit.getByRole('link', { name: 'Photo' })).toHaveAttribute('href', /commons\.wikimedia\.org\/wiki\/File:/);
  await page.getByRole('link', { name: 'Credits and licenses' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Credits and licenses');
  await expect(page.locator('.credits li', { hasText: 'Afghan Bread' })).toContainText('Photo');
});

test('a refused large photo falls back to the small one', async ({ page }) => {
  const [r] = (await (await page.request.get('/data/catalog.json')).json() as { id: string; image: string; small: string }[]).filter((x) => x.image !== x.small);
  await page.route(r!.image, (route) => route.abort());
  page.removeAllListeners('console');
  await page.goto(`/recipe/${r!.id}`);
  await expect(page.locator('.recipe-top img')).toHaveAttribute('src', r!.small);
});

test('filters by diet, with a warning', async ({ page }) => {
  await page.goto('/search');
  await page.getByLabel('Diet').selectOption('Vegan');
  await expect(page.getByText('check every ingredient yourself')).toBeVisible();
  await page.locator('.card a').first().click();
  await expect(page.locator('.facts')).toContainText('Vegan');
});

const full = { v: 1, pantry: ['lamb', 'garlic'], saved: ['w122650', imported.id], imported: [imported], week: [['w122650'], [], [imported.id]], list: [{ source: 'typed', label: '', name: 'Lamb', measure: '2 lb' }, { source: 'recipe:1', label: 'A dish', name: 'Rice', measure: '1 cup' }], ticked: ['rice'] };
for (const path of ['/', '/search?q=lamb', '/search?q=zzzz', '/cook-with', '/recipe/w122650', `/recipe/${imported.id}`, '/cook/w122650', '/saved', '/week', '/list', '/recipe/w96869', '/search?diet=Vegan', '/credits', '/nowhere']) {
  test(`accessible and fits the screen: ${path}`, async ({ page }) => {
    await seed(page, full);
    await page.goto(path);
    await expect(page.locator('h1, .message h2').first()).toBeVisible();
    await expect(page.getByText('Loading the steps')).toHaveCount(0);
    await fits(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
  });
}
