import { useStore } from '../lib/store.ts';
import type { Recipe } from '../lib/types.ts';
import { Card, Message } from '../ui.tsx';
import { ImportForm } from './Import.tsx';

export function Saved({ find }: { find: (id: string) => Recipe | undefined }) {
  const s = useStore();
  const saved = s.saved.map(find).filter((r): r is Recipe => !!r);
  const others = s.imported.filter((r) => !s.saved.includes(r.id));
  return (
    <div class="results">
      <div class="results-top blush"><h1 tabIndex={-1}>Saved recipes</h1></div>
      {saved.length > 0 ? <ul class="cards">{saved.map((r) => <Card key={r.id} recipe={r} />)}</ul>
        : <Message title="Nothing saved yet"><p>Tap the heart on a recipe to keep it here.</p><a class="btn btn-ink" href="/search">Find recipes</a></Message>}
      {others.length > 0 && <><h2>Other imports</h2><ul class="cards">{others.map((r) => <Card key={r.id} recipe={r} />)}</ul></>}
      <ImportForm />
    </div>
  );
}
