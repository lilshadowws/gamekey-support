import { useState } from 'preact/hooks';
import { describe, type Legends } from '../protocol/keycodes';
import { FACTORY_LAYERS } from '../hid/demo';
import { PRESETS } from '../presets';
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
      <Presets {...props} />
      <SecondLayout {...props} />
      <SavedSetups {...props} />
    </>
  );
}

/** Loads a setup, asking first when that would lose the only copy of what is on the keyboard. */
function loadSetup({ setup, saved, onApply }: Props, s: SavedSetup) {
  const kept = [...PRESETS, ...saved].some((o) => sameSetup(o.setup, setup));
  if (!kept && !confirm(`Load “${s.name}”? What is on the keyboard now isn't saved here and will be replaced.`)) return;
  void onApply(s.setup, `“${s.name}” is on the keyboard`);
}

function Presets(props: Props) {
  return (
    <section class="panel">
      <h2>Presets</h2>
      <ul class="setups presets">
        {PRESETS.map((s) => {
          const active = sameSetup(s.setup, props.setup);
          return (
            <li key={s.id}>
              <div><b>{s.name}</b> {active && <span class="active-tag">On the keyboard</span>}<small>{s.hint}</small></div>
              <button type="button" class="primary" disabled={props.busy || active} onClick={() => loadSetup(props, s)}>Load</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SecondLayout({ setup, legends, busy, onApply }: Props) {
  const [choosing, setChoosing] = useState(false);
  const [place, setPlace] = useState<number | null>(null);
  const exists = hasSecondLayout(setup.keymap);
  const { toSecond, toFirst } = switchKeys(setup.keymap);
  const name = ([layer, i]: [number, number]) => {
    // On a main layer the key's own label is "Layout 2", so call it by what is printed on it.
    const code = layer % 3 === 0 ? FACTORY_LAYERS[0][i] : setup.keymap[layer < 3 ? 0 : 3][i];
    const key = describe(code, legends).label || 'the key right of ↑';
    return layer % 3 === 0 ? key : `Fn + ${key}`;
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
          <h2>Layout 2</h2>
          <p class="hint">
            {exists && toSecond && toFirst
              ? <>Press <b>{name(toSecond)}</b> to switch, and <b>{name(toFirst)}</b> to go back.</>
              : exists
                ? 'It has keys but no way to switch. Start it again to fix that.'
                : 'A second layout, one key press away. Starts as a copy of layout 1.'}
          </p>
        </div>
        {!choosing && <button type="button" class={exists ? '' : 'primary'} disabled={busy} onClick={() => setChoosing(true)}>{exists ? 'Start again' : 'Create layout 2'}</button>}
      </header>
      {choosing && (
        <>
          <p class="lead">Pick a switch key. You'll press it together with Fn.</p>
          <Board codes={setup.keymap[0]} legends={legends} selected={place} enabled={(i) => setup.keymap[1][i] === 0 && (setup.keymap[0][i] < 0x4000)} onSelect={setPlace} />
          <div class="row end">
            <button type="button" onClick={() => { setChoosing(false); setPlace(null); }}>Cancel</button>
            <button type="button" class="primary" disabled={busy || place === null} onClick={() => void create()}>Create</button>
          </div>
        </>
      )}
    </section>
  );
}

function SavedSetups(props: Props) {
  const { setup, saved, busy, macroCount, macroSize, onSaved, read, onError } = props;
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
          <p class="hint">Keys, macros and lights together, kept in this browser.</p>
        </div>
        <label class="button">Open file<input type="file" accept="application/json,.json" onChange={(e) => void importFile(e.currentTarget)} /></label>
      </header>
      <ul class="setups">
        {saved.map((s) => {
          const active = sameSetup(s.setup, setup);
          return (
            <li key={s.id}>
              <div>
                <b>{s.name}</b> {active && <span class="active-tag">On the keyboard</span>}
                <small>{s.original ? 'Backup, ' : ''}{new Date(s.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small>
              </div>
              <button type="button" class="primary" disabled={busy || active} onClick={() => loadSetup(props, s)}>Load</button>
              <button type="button" onClick={() => download(s)}>Download</button>
              {!s.original && <button type="button" class="quiet" aria-label={`Delete ${s.name}`} onClick={() => confirm(`Delete “${s.name}” from this browser?`) && onSaved(saved.filter((o) => o.id !== s.id))}>✕</button>}
            </li>
          );
        })}
      </ul>
      <form class="row" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <input type="text" maxLength={60} placeholder="My setup" aria-label="Setup name" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="primary" disabled={busy || !name.trim()}>Save current</button>
      </form>
    </section>
  );
}
