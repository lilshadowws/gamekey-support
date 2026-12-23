import { useMemo, useState } from 'preact/hooks';
import { usePresses } from '../presses';
import type { Keyboard, Knob } from '../protocol/keyboard';
import { describe, KC_NO, keyGroups, layerTap, modNames, modTap, RANGES, tapPart, withMods, type Legends } from '../protocol/keycodes';
import { RB40 } from '../rb40';
import { hasSecondLayout, LAYER_NAMES, layerName, layoutOf, LAYERS_PER_LAYOUT, type Setup } from '../setup';
import { Board } from './Board';
import { KeySelect } from './KeySelect';
import { Tester } from './Tester';

type Target = { kind: 'key'; index: number } | { kind: 'knob'; side: keyof Knob };

interface Props {
  kb: Keyboard;
  setup: Setup;
  legends: Legends;
  busy: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onKey: (layer: number, index: number, code: number) => void;
  onKnob: (layer: number, side: keyof Knob, code: number) => void;
  onCreateLayout: () => void;
}

export function KeysPage({ kb, setup, legends, busy, canUndo, onUndo, onKey, onKnob, onCreateLayout }: Props) {
  const [layer, setLayer] = useState(0);
  const [target, setTarget] = useState<Target | null>(null);
  const [follow, setFollow] = useState(false);
  const layout = layoutOf(layer);
  const missing = layout === 1 && !hasSecondLayout(setup.keymap);

  const presses = usePresses(kb, setup.keymap, busy, missing ? 0 : layout * LAYERS_PER_LAYOUT, (index) => {
    // Typing in the search box must not move the selection.
    if (follow && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName ?? '')) setTarget({ kind: 'key', index });
  });

  const current = target === null ? null : target.kind === 'key' ? setup.keymap[layer][target.index] : setup.knob[layer][target.side];
  const assign = (code: number) => {
    if (!target || code === current) return;
    if (target.kind === 'key') onKey(layer, target.index, code);
    else onKnob(layer, target.side, code);
  };

  return (
    <div class="studio">
      <div class="editor">
        <div class="bar">
          <div class="segment" role="group" aria-label="Layout">
            {[0, 1].map((n) => (
              <button type="button" key={n} class={layout === n ? 'on' : ''} aria-pressed={layout === n} onClick={() => setLayer(n * LAYERS_PER_LAYOUT + (layer % LAYERS_PER_LAYOUT))}>
                Layout {n + 1}
              </button>
            ))}
          </div>
          <div class="segment" role="group" aria-label="Layer">
            {LAYER_NAMES.map((name, i) => {
              const n = layout * LAYERS_PER_LAYOUT + i;
              return (
                <button type="button" key={n} class={layer === n ? 'on' : ''} aria-pressed={layer === n} title={`Layer ${n}`} onClick={() => setLayer(n)}>
                  {name}
                </button>
              );
            })}
          </div>
          <button type="button" class="ghost push" disabled={!canUndo || busy} onClick={onUndo}>Undo</button>
        </div>

        {missing ? (
          <div class="call">
            <h2>Layout 2 is empty</h2>
            <button type="button" class="primary big" onClick={onCreateLayout}>Create it</button>
          </div>
        ) : (
          <>
            <Board
              codes={setup.keymap[layer]}
              legends={legends}
              selected={target?.kind === 'key' ? target.index : null}
              onSelect={(index) => setTarget({ kind: 'key', index })}
            />
            <div class="bar">
              <label class="switch">
                <input type="checkbox" checked={follow} onChange={(e) => { setFollow(e.currentTarget.checked); e.currentTarget.blur(); }} />
                <span>Pick keys by pressing them</span>
              </label>
              <div class="knob push">
                <span>Knob</span>
                {(['left', 'right'] as const).map((side) => {
                  const d = describe(setup.knob[layer][side], legends);
                  return (
                    <button type="button" key={side} class={target?.kind === 'knob' && target.side === side ? 'on' : ''} title={`Turn ${side}: ${d.title}`} onClick={() => setTarget({ kind: 'knob', side })}>
                      {side === 'left' ? '↺' : '↻'} {d.label || 'None'}
                    </button>
                  );
                })}
              </div>
            </div>
            {target === null || current === null ? (
              <p class="empty">Click a key to change it</p>
            ) : (
              <Picker key={target.kind === 'key' ? target.index : target.side} name={target.kind === 'knob' ? `Knob ${target.side}` : null} current={current} layer={layer} legends={legends} macroCount={kb.macroCount} busy={busy} onPick={assign} />
            )}
          </>
        )}
      </div>
      <aside>
        <Tester presses={presses} keymap={setup.keymap} first={missing ? 0 : layout * LAYERS_PER_LAYOUT} legends={legends} />
      </aside>
    </div>
  );
}

interface PickerProps {
  name: string | null;
  current: number;
  layer: number;
  legends: Legends;
  macroCount: number;
  busy: boolean;
  onPick: (code: number) => void;
}

function Picker({ name, current, layer, legends, macroCount, busy, onPick }: PickerProps) {
  const groups = useMemo(() => keyGroups(RB40.layers, macroCount), [macroCount]);
  const [tab, setTab] = useState('Basic');
  const [query, setQuery] = useState('');
  const group = groups.find((g) => g.name === tab);
  const q = query.trim().toLowerCase();
  const keys = q
    ? groups.flatMap((g) => g.keys).filter((k) => {
        const d = describe(k.code, legends);
        return d.label.toLowerCase().includes(q) || d.title.toLowerCase().includes(q) || k.title.toLowerCase().includes(q);
      })
    : group?.keys ?? [];

  return (
    <section class="panel picker" aria-label="Choose a function">
      <header>
        <h2>{name && <small>{name}</small>}{describe(current, legends).title}</h2>
        <button type="button" class="ghost" disabled={busy || current === KC_NO} onClick={() => onPick(KC_NO)}>Clear</button>
      </header>
      <div class="picker-bar">
        <div class="tabs">
          {[...groups.map((g) => g.name), 'Combos'].map((t) => (
            <button type="button" key={t} class={tab === t && !q ? 'tab on' : 'tab'} onClick={() => { setTab(t); setQuery(''); }}>{t}</button>
          ))}
        </div>
        <input type="search" placeholder="Search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} aria-label="Search functions" />
      </div>
      {!name && <FnChoice current={current} layer={layer} legends={legends} busy={busy} onPick={onPick} />}
      {tab === 'Combos' && !q ? (
        <Composer legends={legends} busy={busy} onPick={onPick} />
      ) : (
        <>
          {group?.hint && !q && <p class="hint">{group.hint}</p>}
          <div class="codes">
            {keys.map((k) => {
              const d = describe(k.code, legends);
              return (
                <button type="button" key={k.code} class={k.code === current ? 'code on' : 'code'} title={d.title} disabled={busy} onClick={() => onPick(k.code)}>
                  {d.label}
                </button>
              );
            })}
            {keys.length === 0 && <p class="hint">Nothing matches “{query}”.</p>}
          </div>
        </>
      )}
    </section>
  );
}

/** Fn keys for the layout being edited. A knob can't be held, so it doesn't get them. */
function FnChoice({ current, layer, legends, busy, onPick }: Pick<PickerProps, 'current' | 'layer' | 'legends' | 'busy' | 'onPick'>) {
  const main = layoutOf(layer) * LAYERS_PER_LAYOUT;
  const tap = tapPart(current);
  const choices = [1, 2]
    .map((i) => ({ name: LAYER_NAMES[i], to: main + i }))
    .filter(({ to }) => to !== layer)
    .flatMap(({ name, to }) => [
      { code: RANGES.momentary + to, label: name, title: `${name} while held` },
      ...(tap === null ? [] : [{ code: layerTap(to, tap), label: `${describe(tap, legends).label}, hold for ${name}`, title: `Tap: ${describe(tap, legends).title}. Hold: ${name}` }]),
    ]);
  return (
    <div class="codes fn" role="group" aria-label="Fn key">
      {choices.map((c) => (
        <button type="button" key={c.code} class={c.code === current ? 'code on' : 'code'} title={c.title} aria-pressed={c.code === current} disabled={busy} onClick={() => onPick(c.code)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

const MOD_BITS = [['Ctrl', 1], ['Shift', 2], ['Alt', 4], ['Win', 8]] as const;

function Composer({ legends, busy, onPick }: { legends: Legends; busy: boolean; onPick: (code: number) => void }) {
  const [kind, setKind] = useState<'shortcut' | 'mod' | 'layer'>('shortcut');
  const [mods, setMods] = useState(1);
  const [altGr, setAltGr] = useState(false);
  const [layer, setLayer] = useState(1);
  const [key, setKey] = useState(0x06);
  const bits = altGr ? 0x14 : mods;
  const code = kind === 'shortcut' ? withMods(bits, key) : kind === 'mod' ? modTap(bits, key) : layerTap(layer, key);
  const valid = key > 0 && (kind === 'layer' || bits > 0);
  return (
    <div class="composer">
      <div class="tabs">
        <button type="button" class={kind === 'shortcut' ? 'tab on' : 'tab'} onClick={() => setKind('shortcut')}>Shortcut</button>
        <button type="button" class={kind === 'mod' ? 'tab on' : 'tab'} onClick={() => setKind('mod')}>Tap key, hold modifier</button>
        <button type="button" class={kind === 'layer' ? 'tab on' : 'tab'} onClick={() => setKind('layer')}>Tap key, hold layer</button>
      </div>
      <div class="row">
        {kind === 'layer' ? (
          <label>Hold: <select value={layer} onChange={(e) => setLayer(Number(e.currentTarget.value))}>
            {Array.from({ length: RB40.layers }, (_, n) => <option key={n} value={n}>Layer {n} ({layerName(n)})</option>)}
          </select></label>
        ) : (
          <>
            {MOD_BITS.map(([name, bit]) => (
              <label class="check" key={name}>
                <input type="checkbox" checked={!altGr && (mods & bit) !== 0} disabled={altGr} onChange={() => setMods(mods ^ bit)} /> {name}
              </label>
            ))}
            <label class="check"><input type="checkbox" checked={altGr} onChange={() => setAltGr(!altGr)} /> AltGr</label>
          </>
        )}
        <label>Key: <KeySelect label="Key" value={key} legends={legends} onChange={setKey} /></label>
        <button type="button" class="primary" disabled={busy || !valid} onClick={() => onPick(code)}>
          {valid ? `Use ${kind === 'shortcut' ? describe(code, legends).label : `${describe(key, legends).label} / ${kind === 'mod' ? modNames(bits) : `layer ${layer}`}`}` : 'Pick a modifier'}
        </button>
      </div>
    </div>
  );
}
