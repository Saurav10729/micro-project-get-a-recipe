// Builds the recipe files from the Wikibooks Cookbook: every recipe with a photo whose license allows reuse.
//   npm run catalog              uses the copy in .cache/ if there is one
//   npm run catalog -- --fresh   downloads again (about 2 minutes; Wikimedia asks for slow requests)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { judge } from '../src/lib/complete.ts';
import { honestDiet } from '../src/lib/diet.ts';
import { ingredientsOf, introOf, notesOf, plain, sections, stepsOfPage, summaryOf } from '../src/lib/wikitext.ts';

const cache = new URL('../.cache/wikibooks/', import.meta.url), out = new URL('../public/data/', import.meta.url);

async function api(host, params) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let i = 0; i < 6; i++) {
    await wait(1000);
    const res = await fetch(url, { headers: { 'User-Agent': 'GetARecipe-catalog/1.0 (recipe site build script)' }, signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res.json();
    if (![429, 503].includes(res.status)) throw new Error(`${host}: HTTP ${res.status}`);
    const s = Number(res.headers.get('retry-after')) || 5 * (i + 1);
    console.log(`${host} asks to wait ${s} s`);
    await wait((s + 1) * 1000);
  }
  throw new Error(`${host} is still limiting requests. Try again later.`);
}

async function download() {
  const pages = {}, images = {};
  let more = {};
  do {
    const d = await api('en.wikibooks.org', { action: 'query', generator: 'categorymembers', gcmtitle: 'Category:Recipes with images', gcmlimit: '50', gcmnamespace: '102', prop: 'revisions|pageimages|categories', rvprop: 'content|ids|timestamp', rvslots: 'main', piprop: 'name', pilimit: '50', cllimit: '500', clshow: '!hidden', ...more });
    for (const p of d.query.pages) pages[p.pageid] = { ...pages[p.pageid], ...p, categories: [...(pages[p.pageid]?.categories ?? []), ...(p.categories ?? [])] };
    more = d.continue;
  } while (more);
  const names = [...new Set(Object.values(pages).map((p) => p.pageimage).filter(Boolean))].sort();
  for (let i = 0; i < names.length; i += 50) {
    const { query } = await api('commons.wikimedia.org', { action: 'query', titles: names.slice(i, i + 50).map((n) => `File:${n}`).join('|'), prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '500' });
    const asked = new Map((query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of query.pages) images[(asked.get(p.title) ?? p.title).slice(5).replaceAll(' ', '_')] = p.imageinfo?.[0] ?? null;
  }
  await mkdir(cache, { recursive: true });
  await writeFile(new URL('pages.json', cache), JSON.stringify(pages));
  await writeFile(new URL('images.json', cache), JSON.stringify(images));
}

const load = async (name) => JSON.parse(await readFile(new URL(name, cache), 'utf8'));
if (process.argv.includes('--fresh') || !(await load('images.json').catch(() => null))) await download();
const pages = await load('pages.json'), images = await load('images.json');

/** A photo we may publish: public domain, CC0, CC BY or CC BY-SA, with its author where one must be named. */
function photoOf(name) {
  const i = images[name], meta = (k) => plain(i?.extmetadata?.[k]?.value ?? '').replace(/\s+/g, ' ').trim();
  const license = meta('LicenseShortName').replace(/^Public domain$/i, 'public domain');
  if (!i?.thumburl || i.width < 400 || !/^(public domain|CC0|CC BY(-SA)? \d)/.test(license)) return null;
  const by = (meta('Attribution') || meta('Artist') || meta('Credit')).replace(/^(photo(graph)? )?by:? /i, '').replace(/^No machine-readable author provided\.\s*(.+?) assumed.*$/, '$1').replace(/~commonswiki/, '').replace(/\s*\(talk\)/g, '').slice(0, 90);
  if (!by && license.startsWith('CC BY')) return null;
  const small = i.thumburl.split('?')[0];
  return { small, credit: { ...(by ? { by } : {}), license, ...(meta('LicenseUrl') ? { licenseUrl: meta('LicenseUrl').replace(/^http:/, 'https:') } : {}), page: i.descriptionurl }, large: i.width > 960 ? small.replace('/500px-', '/960px-') : i.url.split('?')[0] };
}

// What a dish is comes from its own categories. Only if they don't say does its main ingredient decide.
const DISH = [
  ['Drinks', /beverage|tea and tisane|cocktail|for juice|smoothie|milkshake|plant milk|coffee/], ['Sauces and dips', /sauces? and condiment|for (.* )?sauce|condiment|salsa|\bdips?\b|chutney|pesto|marinade|spread|dressing/],
  ['Soups and stews', /soup|stew|chowder|borscht|for chili|broth/], ['Breakfast', /breakfast|pancake|omelette|porridge|crêpe|waffle/],
  ['Desserts', /dessert|cake|cookie|pies and tarts|pudding|custard|confection|meringue|brownie|pavlova|halva|caramel|whipped|frosting|\bbars\b|cupcake/], ['Bread', /bread|focaccia|muffin|dough|pastries|scone/],
  ['Salads', /salad/], ['Pasta and noodles', /pasta|noodle|lasagna/], ['Seafood', /sushi|pescatarian/], ['Snacks', /appetizer|snack|fritter|dumpling|sandwich|pizza|burrito|hamburger/],
];
const MAIN = [
  ['Chicken', /using (whole )?chicken/], ['Beef', /using (beef|ground beef|corned beef|veal|steak)/], ['Lamb', /using (lamb|mutton|goat)/], ['Pork', /using (pork|ground pork|bacon|ham|sausage|pancetta|chorizo)/],
  ['Seafood', /using (fish|shrimp|prawn|salmon|tuna|cod|crab|mussel|clam|squid|seafood|smoked salmon|white fish)/], ['Rice and grains', /using (rice|white rice|lentil|quinoa|couscous|bulgur)|swallow|risotto|biryani|dal\b|fried rice/], ['Sides', /side dish/],
];
// Dishes whose name says more than their categories do.
const NAMED = [
  ['Drinks', /\btea$|chai|lemonade|cola$|milkshake/], ['Soups and stews', /\b(soup|stew|ramen)\b/], ['Pasta and noodles', /spaghetti|pasta|penne|\bziti|noodles|chow mein|pad thai|mac and cheese|lasagn|ravioli/],
  ['Breakfast', /omelet|shakshuka|scramble|poached egg|boiled eggs|egg toast|akamu/], ['Desserts', /ice pops|oat bars|coconut bites|syrup and nuts/], ['Bread', /friendship bread/],
  ['Sauces and dips', /ketchup|chimichurri|^zhug|beurre manié|red bean paste|sauce$/], ['Rice and grains', /fried rice|risotto|paella|jollof|ofada/], ['Seafood', /\bfish\b/],
  ['Beef', /^steak and/], ['Chicken', /^locrio/], ['Sides', /plantain|\byams?\b|sweet potato|refried beans|green bean/], ['Mains', /vegetable pie|spanakopita|zucchini pie|roast(ed)? (brined )?turkey|shashlik|bean porridge/],
];
function kindOf(name, cats) {
  const bare = name.toLowerCase().replace(/ i+$/, ''), named = NAMED.find(([, re]) => re.test(re.source.includes('fish') || re.source.includes('syrup') ? bare : bare.replace(/\s*\(.*?\)/g, '')));
  if (named) return named[0];
  const lower = cats.map((c) => c.toLowerCase().replace(/ recipes$/, '')), dish = lower.filter((c) => !c.startsWith('recipes using')).join('\n');
  const meat = /\b(chicken|beef|lamb|pork)\b/i.exec(name)?.[1].toLowerCase();
  const kind = DISH.find(([, re]) => re.test(dish))?.[0];
  if (meat && (!kind || ['Sauces and dips', 'Snacks', 'Breakfast'].includes(kind))) return meat[0].toUpperCase() + meat.slice(1);
  return kind ?? MAIN.find(([, re]) => re.test(lower.join('\n')))?.[0] ?? 'Mains';
}
const same = Object.fromEntries('Indian Italian English Nigerian Filipino French Japanese Egyptian Austrian Mexican Spanish Indonesian German Chinese Greek Pakistani Thai Colombian Australian Algerian Vietnamese Malaysian Libyan Turkish Korean Swedish Canadian Peruvian Bulgarian Scottish Polish Welsh Irish Cuban Afghan Ethiopian Brazilian Argentine Finnish Cameroonian Danish Gambian Nepali Hungarian Romanian Russian Tibetan Dutch Belgian Iranian Israeli Liberian Ukrainian'.split(' ').map((c) => [c, c]));
const CUISINE = { ...same, 'New Zealand': 'New Zealand', 'South African': 'South African', 'Sri Lankan': 'Sri Lankan', 'Puerto Rican': 'Puerto Rican', Dominican: 'Dominican', Sylheti: 'Bangladeshi', Bengali: 'Bangladeshi', 'South Indian': 'Indian', Punjabi: 'Indian', Pashtun: 'Afghan', Hausa: 'Nigerian', Yoruba: 'Nigerian', Igbo: 'Nigerian', Efik: 'Nigerian', Tiv: 'Nigerian', 'National Nigerian': 'Nigerian', Cornish: 'English', Sundanese: 'Indonesian', 'Jewish Yemenite': 'Yemeni', 'United States': 'American', 'Southern U.S.': 'American', Southwestern: 'American', 'Tex-Mex': 'American', Texas: 'American', Louisiana: 'American', Californian: 'American', 'Native American': 'American' };
const PLACE = { India: 'Indian', 'United Kingdom': 'British', 'United States': 'American', Italy: 'Italian', Philippines: 'Filipino', France: 'French', Austria: 'Austrian', Spain: 'Spanish', Japan: 'Japanese', Nigeria: 'Nigerian', Mexico: 'Mexican', Colombia: 'Colombian', Korea: 'Korean', Pakistan: 'Pakistani', Greece: 'Greek', China: 'Chinese', Australia: 'Australian', 'New Zealand': 'New Zealand', Algeria: 'Algerian', Germany: 'German', Indonesia: 'Indonesian', Romania: 'Romanian', Vietnam: 'Vietnamese', Sylhet: 'Bangladeshi', Peru: 'Peruvian', Bulgaria: 'Bulgarian', Brazil: 'Brazilian', Malaysia: 'Malaysian', Finland: 'Finnish', Denmark: 'Danish', 'Sri Lanka': 'Sri Lankan', Ireland: 'Irish', Afghanistan: 'Afghan', Ukraine: 'Ukrainian', Tibet: 'Tibetan', Iran: 'Iranian', Scotland: 'Scottish', Turkey: 'Turkish', Ethiopia: 'Ethiopian', Nepal: 'Nepali', Hungary: 'Hungarian', Canada: 'Canadian', Poland: 'Polish', California: 'American', Cuba: 'Cuban', Sweden: 'Swedish', Egypt: 'Egyptian', Thailand: 'Thai', Argentina: 'Argentine', Wales: 'Welsh', Lebanon: 'Lebanese', Norway: 'Norwegian', Venezuela: 'Venezuelan', Taiwan: 'Taiwanese', 'South Africa': 'South African', Armenia: 'Armenian', Czechia: 'Czech' };

const recipes = [], details = {}, left = {};
const drop = (why, title) => { (left[why] ??= []).push(title.slice(9)); };
for (const p of Object.values(pages)) {
  const text = p.revisions[0].slots.main.content, cats = (p.categories ?? []).map((c) => c.title.slice(9)), all = cats.join('\n');
  const name = plain(p.title.replace(/^Cookbook:/, '')).trim();
  if (cats.includes('Incomplete recipes')) { drop('marked incomplete', p.title); continue; }
  const photo = p.pageimage && photoOf(p.pageimage);
  if (!photo) { drop('no usable photo', p.title); continue; }
  const s = sections(text), pick = (re) => [...s].filter(([h]) => re.test(h)).map(([, body]) => body).join('\n');
  const ingredients = ingredientsOf(pick(/^(main )?ingredients?$/)), steps = stepsOfPage(pick(/^(procedures?|preparation|instructions|directions|method)\b(?!.*brief)/));
  if (ingredients.length < 2 || !steps.length) { drop('no ingredients or steps found', p.title); continue; }
  const verdict = judge(name, ingredients, steps);
  if (!verdict.keep) { drop(verdict.why.startsWith('never') ? 'skips its own ingredients' : verdict.why, p.title); continue; }
  const box = summaryOf(text), claimed = ['Vegan', 'Vegetarian', 'Gluten-free'].filter((d) => new RegExp(`^(Naturally )?${d} recipes$`, 'im').test(all));
  if (claimed.includes('Vegan') && !claimed.includes('Vegetarian')) claimed.push('Vegetarian');
  const diet = honestDiet(claimed, ingredients);
  if (diet.length < claimed.length) (left['(kept, but diet label dropped)'] ??= []).push(name);
  const cuisine = cats.map((c) => CUISINE[c.replace(/ recipes$/, '')]).find(Boolean) ?? PLACE[/\[\[Cookbook:Cuisine[_ ]of[_ ](?:the[_ ])?([^|\]#]+)/i.exec(text.slice(0, 900))?.[1].replaceAll('_', ' ').trim()] ?? '';
  const level = Number(box.difficulty) || { 'Very Easy': 1, Easy: 2, 'Medium Difficulty': 3, Difficult: 4 }[/^(Very Easy|Easy|Medium Difficulty|Difficult) recipes$/m.exec(all)?.[1]];
  const id = `w${p.pageid}`;
  recipes.push({
    id, name, category: kindOf(name, cats), country: cuisine, image: photo.large, small: photo.small, ingredients,
    source: `https://en.wikibooks.org/wiki/${encodeURIComponent(p.title.replaceAll(' ', '_')).replaceAll('%3A', ':').replaceAll('%2F', '/')}`,
    serves: box.servings || box.yield || undefined, time: /\d.*(min|hour|hr|day|week|sec)/i.test(box.time ?? '') ? box.time : undefined, difficulty: level >= 1 && level <= 5 ? level : undefined, diet: diet.length ? diet : undefined, unused: verdict.unused.length ? verdict.unused : undefined,
  });
  const notes = notesOf(pick(/^(warnings|notes?|tips|variations)\b/));
  details[id] = { steps, about: introOf(s.get('')) || undefined, notes: notes.length ? notes : undefined, photo: photo.credit };
}
if (recipes.length < 500) throw new Error(`Only ${recipes.length} recipes. Not overwriting the catalog.`);
// "Baklava I" is only numbered on Wikibooks to tell versions apart. With one version left the number says nothing.
const plainName = (n) => n.replace(/ (I|II|III|IV)$/, ''), versions = Map.groupBy(recipes, (r) => plainName(r.name));
for (const r of recipes) if (versions.get(plainName(r.name)).length === 1) r.name = plainName(r.name);
recipes.sort((a, b) => a.name.localeCompare(b.name));
await mkdir(out, { recursive: true });
await writeFile(new URL('catalog.json', out), JSON.stringify(recipes));
await writeFile(new URL('details.json', out), JSON.stringify(details));
console.log(`${recipes.length} recipes`);
for (const [why, names] of Object.entries(left)) console.log(`left out, ${why}: ${names.length} (${names.slice(0, 12).join('; ')}${names.length > 12 ? '; ...' : ''})`);
