import { useDetails } from '../lib/catalog.ts';
import type { Recipe } from '../lib/types.ts';
import { LoadFailed } from '../ui.tsx';
import { PhotoCredit } from './Recipe.tsx';

const out = { target: '_blank', rel: 'noopener noreferrer' };

export function Credits({ recipes }: { recipes: Recipe[] }) {
  const all = useDetails();
  return (
    <article class="credits">
      <h1 tabIndex={-1}>Credits and licenses</h1>
      <p>The recipes were written by the contributors of the <a href="https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents" {...out}>Wikibooks Cookbook</a> and shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" {...out}>CC BY-SA 4.0</a>. This site reformats them: it splits the methods into steps, shortens the introductions and sorts the dishes. You may reuse these versions under the same license.</p>
      <p>The photos are from Wikimedia Commons and are shown cropped. Each one has its own author and license, listed below. Wikibooks and Wikimedia don't endorse this site.</p>
      <p><a href="/licenses.txt" {...out}>Licenses of the software and font</a></p>
      <h2>Recipes and photos</h2>
      {all.status === 'failed' ? <LoadFailed retry={all.retry} /> : all.status === 'loading' ? <p role="status">Loading the credits…</p> : (
        <ul>{recipes.map((r) => <li key={r.id}><a href={r.source} {...out}>{r.name}</a>. <PhotoCredit photo={all.data[r.id]!.photo} /></li>)}</ul>
      )}
    </article>
  );
}
