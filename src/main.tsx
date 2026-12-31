import '@fontsource-variable/bricolage-grotesque/wdth.css';
import './styles.css';
import { render } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { Basket, Calendar, Heart, Search } from './icons.tsx';
import { preload, useCatalog } from './lib/catalog.ts';
import { startRouter, useLocation } from './lib/router.ts';
import { mergeList } from './lib/shopping.ts';
import { saveFailed, useStore } from './lib/store.ts';
import { LoadFailed, Message, Timers } from './ui.tsx';
import { Cook } from './views/Cook.tsx';
import { Credits } from './views/Credits.tsx';
import { Home } from './views/Home.tsx';
import { Planner } from './views/Planner.tsx';
import { RecipePage } from './views/Recipe.tsx';
import { Results } from './views/Results.tsx';
import { Saved } from './views/Saved.tsx';
import { Shopping } from './views/Shopping.tsx';

function Page() {
  const { path } = useLocation();
  const { imported } = useStore();
  const catalog = useCatalog();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const ready = catalog.status === 'ready';
  const data = catalog.status === 'ready' ? catalog.data : undefined;
  const all = useMemo(() => [...imported, ...(data ?? [])], [imported, data]);

  useEffect(() => {
    const h1 = main.current?.querySelector('h1');
    document.title = path === '/' || !h1 ? 'Get A Recipe' : `${h1.textContent} | Get A Recipe`;
    if (!first.current) h1?.focus({ preventScroll: true });
    if (ready) first.current = false;
  }, [path, ready]);

  let view;
  if (catalog.status === 'failed') view = <LoadFailed retry={catalog.retry} />;
  else if (catalog.status === 'loading') view = <div class="loading" role="status"><span class="plate" />Setting the table…</div>;
  else {
    const id = /^\/(?:recipe|cook)\/([\w-]+)$/.exec(path)?.[1];
    const find = (x: string) => all.find((r) => r.id === x);
    const recipe = id && find(id);
    view = path === '/' ? <Home recipes={catalog.data} />
      : path === '/search' ? <Results key="search" recipes={all} byPantry={false} />
        : path === '/cook-with' ? <Results key="pantry" recipes={all} byPantry />
          : path === '/saved' ? <Saved find={find} />
            : path === '/week' ? <Planner recipes={all} find={find} />
              : path === '/list' ? <Shopping />
              : path === '/credits' ? <Credits recipes={catalog.data} />
          : recipe ? path.startsWith('/cook/') ? <Cook key={recipe.id} recipe={recipe} /> : <RecipePage key={recipe.id} recipe={recipe} />
            : <Message title={id ? "That recipe isn't here" : "That page isn't here"}><p>It may have been removed, or the link is wrong.</p><a class="btn btn-ink" href="/">Back to the kitchen</a></Message>;
  }
  return <main id="main" ref={main}>{view}</main>;
}

function Nav() {
  const { path } = useLocation();
  const { saved, imported, list, ticked } = useStore();
  const catalog = useCatalog();
  // A saved recipe can leave the catalog when it is rebuilt, so only those that can be shown are counted.
  const ids = useMemo(() => new Set([...imported, ...(catalog.status === 'ready' ? catalog.data : [])].map((r) => r.id)), [imported, catalog.status]);
  const toBuy = mergeList(list).filter((l) => !ticked.includes(l.key)).length;
  const items = [['/search', 'Find', Search, 0], ['/saved', 'Saved', Heart, saved.filter((id) => ids.has(id)).length], ['/week', 'Week', Calendar, 0], ['/list', 'List', Basket, toBuy]] as const;
  return (
    <nav aria-label="Main">
      {items.map(([to, label, Icon, n]) => <a key={to} href={to} aria-current={path === to ? 'page' : undefined}><Icon /><span>{label}</span>{n > 0 && <b>{n}</b>}</a>)}
    </nav>
  );
}

function App() {
  useStore();
  const { path } = useLocation();
  if (path.startsWith('/cook/')) return <div class="cooking"><Page /><Timers /></div>;
  return (
    <>
      <a class="skip" href="#main">Skip to content</a>
      <header class="top"><a class="logo" href="/">Get A Recipe</a><Nav /></header>
      {saveFailed() && <p class="warning" role="alert">This browser isn't letting the site save anything, so your changes will be lost when you close it.</p>}
      <Page />
      <Timers />
      <footer><p>Recipes from the <a href="https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents" target="_blank" rel="noopener noreferrer">Wikibooks Cookbook</a>, photos from Wikimedia Commons. <a href="/credits">Credits and licenses</a></p><p>Your kitchen and saved recipes stay in this browser.</p></footer>
    </>
  );
}

preload();
startRouter();
render(<App />, document.getElementById('app')!);
