import { useState } from 'preact/hooks';
import { describe, type Legends } from '../protocol/keycodes';
import { fromFile, hasSecondLayout, newSaved, sameSetup, switchKeys, toFile, withSecondLayout, type SavedSetup, type Setup } from '../setup';
import { Board } from './Board';

interface Props {
  setup: Setup;
  saved: SavedSetup[];
  legends: Legends;
  busy: boolean;
  macroCount: number;
  macroSize: number;
  onSaved: (list: SavedSetup[]) => void;
  onApply: (target: Setup, doneText: string) => Promise<boolean>;
  read: () => Promise<Setup>;
  onError: (text: string) => void;
}

function download(saved: SavedSetup) {
  const url = URL.createObjectURL(new Blob([toFile(saved)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `rb40-${saved.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'setup'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LayoutsPage(props: Props) {
  return (
    <>
      <SecondLayout {...props} />
      <SavedSetups {...props} />
    </>
  );
}

function SecondLayout({ setup, legends, busy, onApply }: Props) {
  const [choosing, setChoosing] = useState(false);
  const [place, setPlace] = useState<number | null>(null);
  const exists = hasSecondLayout(setup.keymap);
  const { toSecond, toFirst } = switchKeys(setup.keymap);
  const name = ([layer, i]: [number, number]) => {
    const main = describe(setup.keymap[layer < 3 ? 0 : 3][i], legends).label || 'the key right of ↑';
    return layer % 3 === 0 ? main : `Fn + ${main}`;
  };

  const create = async () => {
    if (place === null) return;
    if (exists && !confirm('Layout 2 already has keys. Replace it with a fresh copy of layout 1?')) return;
    if (await onApply({ ...setup, keymap: withSecondLayout(setup.keymap, place) }, 'Layout 2 is on the keyboard')) {
      setChoosing(false);
      setPlace(null);
    }
  };

  return (
    <section class="panel">
      <header>
        <div>
          <h2>Two layouts on the keyboard</h2>
          <p class="now">
            {exists && toSecond && toFirst
              ? <>Press <b>{name(toSecond)}</b> to go to layout 2 and <b>{name(toFirst)}</b> to come back. This works without this page, on any computer.</>
              : exists
                ? 'Layout 2 has keys, but there is no key to switch both ways. Create it again, or add “Go to 3” and “Go to 0” on the Keys page.'
                : 'Keep a second complete layout on the keyboard and switch with one key press, on any computer. It starts as a copy of layout 1, and you change it on the Keys page.'}
          </p>
        </div>
        {!choosing && <button type="button" class={exists ? '' : 'primary'} disabled={busy} onClick={() => setChoosing(true)}>{exists ? 'Start layout 2 again' : 'Create layout 2'}</button>}
      </header>
      {choosing && (
        <>
          <p><b>Pick the switch key.</b> These are the free keys on your Fn layer. You will press Fn (hold the right spacebar) together with the one you choose.</p>
          <Board codes={setup.keymap[0]} legends={legends} selected={place} enabled={(i) => setup.keymap[1][i] === 0 && (setup.keymap[0][i] < 0x4000)} onSelect={setPlace} />
          <div class="row end">
            <button type="button" onClick={() => { setChoosing(false); setPlace(null); }}>Cancel</button>
            <button type="button" class="primary" disabled={busy || place === null} onClick={() => void create()}>Put layout 2 on the keyboard</button>
          </div>
        </>
      )}
      <p class="hint">After unplugging or switching off, the keyboard should start in layout 1 again.</p>
    </section>
  );
}

function SavedSetups({ setup, saved, busy, macroCount, macroSize, onSaved, onApply, read, onError }: Props) {
  const [name, setName] = useState('');

  const save = async () => {
    try {
      // Read again: lights may have been changed with the keyboard's own keys.
      onSaved([...saved, newSaved(name.trim(), await read())]);
      setName('');
    } catch (e) {
      onError((e as Error).message);
    }
  };

  const load = (s: SavedSetup) => {
    const kept = saved.some((o) => sameSetup(o.setup, setup));
    if (!kept && !confirm(`Load “${s.name}”? What is on the keyboard now isn't saved here and will be replaced.`)) return;
    void onApply(s.setup, `“${s.name}” is on the keyboard`);
  };

  const importFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const { name: fileName, setup: imported } = fromFile(await file.text(), macroCount, macroSize);
      onSaved([...saved, newSaved(fileName, imported)]);
    } catch (e) {
      onError((e as Error).message);
    }
  };

  return (
    <section class="panel">
      <header>
        <div>
          <h2>Saved setups</h2>
          <p class="now">A setup is everything at once: all layers, macros and lights. Setups are kept in this browser. Download the ones you don't want to lose.</p>
        </div>
        <label class="button">Open a file<input type="file" accept="application/json,.json" onChange={(e) => void importFile(e.currentTarget)} /></label>
      </header>
      <ul class="setups">
        {saved.map((s) => {
          const active = sameSetup(s.setup, setup);
          return (
            <li key={s.id}>
              <div>
                <b>{s.name}</b> {active && <span class="active-tag">On the keyboard</span>}
                <small>{s.original ? 'Automatic backup, ' : ''}{new Date(s.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small>
              </div>
              <button type="button" class="primary" disabled={busy || active} onClick={() => load(s)}>Load onto keyboard</button>
              <button type="button" onClick={() => download(s)}>Download</button>
              {!s.original && <button type="button" class="quiet" aria-label={`Delete ${s.name}`} onClick={() => confirm(`Delete “${s.name}” from this browser?`) && onSaved(saved.filter((o) => o.id !== s.id))}>✕</button>}
            </li>
          );
        })}
      </ul>
      <form class="row" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <input type="text" maxLength={60} placeholder="Name, for example Gaming" aria-label="Setup name" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="primary" disabled={busy || !name.trim()}>Save what's on the keyboard</button>
      </form>
    </section>
  );
}
