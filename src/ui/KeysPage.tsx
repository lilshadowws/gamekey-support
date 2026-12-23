import { useEffect, useMemo, useState } from 'preact/hooks';
import { describe, KC_NO, keyGroups, layerTap, modNames, modTap, withMods, type Legends } from '../protocol/keycodes';
import type { Knob } from '../protocol/keyboard';
import { RB40 } from '../rb40';
import { hasSecondLayout, LAYER_NAMES, layerName, layoutOf, LAYERS_PER_LAYOUT, type Setup } from '../setup';
import { Board } from './Board';
import { KeySelect } from './KeySelect';
import { usbCode } from './physical';

type Target = { kind: 'key'; index: number } | { kind: 'knob'; side: keyof Knob };

interface Props {
  setup: Setup;
  legends: Legends;
  macroCount: number;
  busy: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onKey: (layer: number, index: number, code: number) => void;
  onKnob: (layer: number, side: keyof Knob, code: number) => void;
}

export function KeysPage({ setup, legends, macroCount, busy, canUndo, onUndo, onKey, onKnob }: Props) {
  const [layer, setLayer] = useState(0);
  const [target, setTarget] = useState<Target | null>(null);
  const [byPress, setByPress] = useState(false);
  const second = hasSecondLayout(setup.keymap);

  useEffect(() => {
    if (!byPress) return;
    const onDown = (e: KeyboardEvent) => {
      const code = usbCode(e.code);
      if (code === undefined) return;
      e.preventDefault();
      const base = setup.keymap[layoutOf(layer) * LAYERS_PER_LAYOUT];
      // A tap-hold key such as Space sends its plain key, so compare that part too.
      let index = base.indexOf(code);
      if (index < 0) index = base.findIndex((c) => c >= 0x2000 && c < 0x5000 && (c & 0xff) === code);
      if (index >= 0) setTarget({ kind: 'key', index });
    };
    window.addEventListener('keydown', onDown, true);
    return () => window.removeEventListener('keydown', onDown, true);
  }, [byPress, setup.keymap, layer]);

  const current = target === null ? null : target.kind === 'key' ? setup.keymap[layer][target.index] : setup.knob[layer][target.side];
  const assign = (code: number) => {
    if (!target || code === current) return;
    if (target.kind === 'key') onKey(layer, target.index, code);
    else onKnob(layer, target.side, code);
  };

  return (
    <>
      <div class="toolbar">
        <div class="layers" role="group" aria-label="Layer">
          {[0, 1].map((layout) => (
            <div class="layer-set" key={layout}>
              <span class="set-name">Layout {layout + 1}{layout === 1 && !second ? ' (empty)' : ''}</span>
              {LAYER_NAMES.map((name, i) => {
                const n = layout * LAYERS_PER_LAYOUT + i;
                return (
                  <button type="button" key={n} class={layer === n ? 'tab on' : 'tab'} aria-pressed={layer === n} title={`Layer ${n}`} onClick={() => setLayer(n)}>
                    {name} <small>{n}</small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <button type="button" disabled={!canUndo || busy} onClick={onUndo}>Undo</button>
      </div>

      <Board
        codes={setup.keymap[layer]}
        legends={legends}
        selected={target?.kind === 'key' ? target.index : null}
        onSelect={(index) => setTarget({ kind: 'key', index })}
      />

      <div class="under-board">
        <label class="check">
          <input type="checkbox" checked={byPress} onChange={(e) => { setByPress(e.currentTarget.checked); e.currentTarget.blur(); }} />
          Select a key by pressing it on the keyboard
        </label>
        <span class="knob">
          Knob, if you have one fitted:
          {(['left', 'right'] as const).map((side) => {
            const d = describe(setup.knob[layer][side], legends);
            return (
              <button type="button" key={side} class={target?.kind === 'knob' && target.side === side ? 'on' : ''} title={d.title} onClick={() => setTarget({ kind: 'knob', side })}>
                {side === 'left' ? '↺' : '↻'} {d.label || 'nothing'}
              </button>
            );
          })}
        </span>
      </div>

      {target === null || current === null ? (
        <p class="empty">Click a key on the board, then choose what it should do.</p>
      ) : (
        <Picker
          heading={`${target.kind === 'knob' ? `Knob ${target.side}` : 'This key'} on ${layerName(layer)}`}
          current={current}
          legends={legends}
          macroCount={macroCount}
          busy={busy}
          onPick={assign}
          capturing={byPress}
        />
      )}
    </>
  );
}

interface PickerProps {
  heading: string;
  current: number;
  legends: Legends;
  macroCount: number;
  busy: boolean;
  capturing: boolean;
  onPick: (code: number) => void;
}

function Picker({ heading, current, legends, macroCount, busy, capturing, onPick }: PickerProps) {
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
        <div>
          <h2>{heading}</h2>
          <p class="now">Now: <b>{describe(current, legends).title}</b></p>
        </div>
        <button type="button" disabled={busy || current === KC_NO} onClick={() => onPick(KC_NO)}>Do nothing</button>
      </header>
      <div class="picker-bar">
        <div class="tabs">
          {[...groups.map((g) => g.name), 'Shortcuts & tap-hold'].map((name) => (
            <button type="button" key={name} class={tab === name && !q ? 'tab on' : 'tab'} onClick={() => { setTab(name); setQuery(''); }}>{name}</button>
          ))}
        </div>
        <input type="search" placeholder={capturing ? 'Turn off key pressing to search' : 'Search functions'} disabled={capturing} value={query} onInput={(e) => setQuery(e.currentTarget.value)} aria-label="Search functions" />
      </div>
      {tab === 'Shortcuts & tap-hold' && !q ? (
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
        <button type="button" class={kind === 'mod' ? 'tab on' : 'tab'} onClick={() => setKind('mod')}>Tap for key, hold for modifier</button>
        <button type="button" class={kind === 'layer' ? 'tab on' : 'tab'} onClick={() => setKind('layer')}>Tap for key, hold for layer</button>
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
