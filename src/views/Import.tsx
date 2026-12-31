import { useState } from 'preact/hooks';
import { Link } from '../icons.tsx';
import type { ImportError } from '../lib/import.ts';
import { navigate } from '../lib/router.ts';
import { addImported } from '../lib/store.ts';
import type { Recipe } from '../lib/types.ts';

const WHY: Record<ImportError, string> = {
  'bad-url': "That doesn't look like a web address. Copy the full link to the recipe page.",
  'not-allowed': "That site doesn't allow other apps to read this page.",
  refused: 'That site turned the request away. Some recipe sites block every app.',
  missing: "That page doesn't exist. Check the link.",
  'no-recipe': "There's no readable recipe on that page. Link to a single recipe, not a list.",
  'too-big': 'That page is too large to read.',
  unreachable: "That site didn't answer. Try again in a minute.",
};

export function ImportForm() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/import?url=${encodeURIComponent(url.trim())}`, { signal: AbortSignal.timeout(15_000) });
      const body = await res.json() as Recipe & { error?: ImportError };
      if (body.error || !res.ok) setError(WHY[body.error ?? 'unreachable'] ?? WHY.unreachable);
      else { addImported(body); navigate(`/recipe/${body.id}`); }
    } catch { setError(WHY.unreachable); }
    setBusy(false);
  };
  return (
    <section class="import basil">
      <h2>Found one somewhere else?</h2>
      <form onSubmit={submit}>
        <label for="import-url">Paste a link to a recipe and it joins your saved ones.</label>
        <div class="field"><Link /><input id="import-url" type="text" inputMode="url" autocomplete="off" autocapitalize="none" spellcheck={false} value={url} onInput={(e) => { setUrl(e.currentTarget.value); setError(''); }} placeholder="https://" aria-invalid={!!error} aria-describedby="import-error" /><button class="btn btn-ink" disabled={busy}>{busy ? 'Reading…' : 'Import'}</button></div>
        <p id="import-error" role="alert">{error}</p>
      </form>
    </section>
  );
}
