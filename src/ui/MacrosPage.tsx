import { useState } from 'preact/hooks';
import { describe, type Legends } from '../protocol/keycodes';
import { encodeMacro, encodeMacros, fromKeyboard, toKeyboard, type Macro, type MacroStep } from '../protocol/macros';
import { KeySelect } from './KeySelect';

interface Props {
  macros: Macro[];
  size: number;
  legends: Legends;
  busy: boolean;
  onSave: (macros: Macro[]) => void;
}

const ADD: [string, MacroStep[]][] = [
  ['Type text', [{ type: 'text', text: '' }]],
  ['Press a key', [{ type: 'tap', code: 0x28 }]],
  ['Shortcut', [{ type: 'down', code: 0xe0 }, { type: 'tap', code: 0x06 }, { type: 'up', code: 0xe0 }]],
  ['Pause', [{ type: 'delay', ms: 100 }]],
];
const VERB = { tap: 'Press', down: 'Hold down', up: 'Let go of' } as const;

function summary(macro: Macro, legends: Legends): string {
  if (!macro.length) return 'Empty';
  return macro
    .map((s) => (s.type === 'text' ? `“${s.text}”` : s.type === 'delay' ? `${s.ms} ms` : `${s.type === 'down' ? '↓' : s.type === 'up' ? '↑' : ''}${describe(s.code, legends).label}`))
    .join(' ');
}

export function MacrosPage({ macros, size, legends, busy, onSave }: Props) {
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState<Macro | null>(null);
  const shown = (i: number) => fromKeyboard(macros[i], legends);
  const steps = draft ?? shown(active);

  const change = (next: Macro) => setDraft(next);
  const replace = (i: number, step: MacroStep) => change(steps.map((s, n) => (n === i ? step : s)));

  let all: Macro[] | null = null;
  let error = '';
  let used = 0;
  try {
    const cleaned = steps.filter((s) => s.type !== 'text' || s.text !== '');
    all = macros.map((m, i) => (i === active ? toKeyboard(cleaned, legends) : m));
    used = all.reduce((n, m) => n + encodeMacro(m).length + 1, 0);
    encodeMacros(all, size);
  } catch (e) {
    error = (e as Error).message;
  }

  const open = (i: number) => {
    if (i === active) return;
    if (draft && !confirm('Discard your unsaved changes to this macro?')) return;
    setDraft(null);
    setActive(i);
  };

  return (
    <section class="panel macros">
      <nav aria-label="Macros">
        {macros.map((_, i) => (
          <button type="button" key={i} class={i === active ? 'on' : ''} onClick={() => open(i)}>
            <b>M{i}</b> <span>{summary(shown(i), legends)}</span>
          </button>
        ))}
      </nav>
      <div class="macro-edit">
        <h2>Macro {active}</h2>
        <p class="now">Runs these steps in order. To use it, give a key “M{active}” on the Keys page.</p>
        <ol>
          {steps.map((step, i) => (
            <li key={i}>
              {step.type === 'text' ? (
                <input type="text" class="wide" placeholder="Text to type" aria-label="Text to type" value={step.text} onInput={(e) => replace(i, { type: 'text', text: e.currentTarget.value })} />
              ) : step.type === 'delay' ? (
                <label>Wait <input type="number" min={0} max={9999} value={step.ms} onInput={(e) => replace(i, { type: 'delay', ms: Number(e.currentTarget.value) })} /> ms</label>
              ) : (
                <>
                  <select aria-label="Action" value={step.type} onChange={(e) => replace(i, { type: e.currentTarget.value as 'tap', code: step.code })}>
                    {(['tap', 'down', 'up'] as const).map((t) => <option key={t} value={t}>{VERB[t]}</option>)}
                  </select>
                  <KeySelect label="Key" modifiers value={step.code} legends={legends} onChange={(code) => replace(i, { type: step.type, code })} />
                </>
              )}
              <button type="button" class="quiet" aria-label="Move up" disabled={i === 0} onClick={() => change([...steps.slice(0, i - 1), step, steps[i - 1], ...steps.slice(i + 1)])}>↑</button>
              <button type="button" class="quiet" aria-label="Remove step" onClick={() => change(steps.filter((_, n) => n !== i))}>✕</button>
            </li>
          ))}
        </ol>
        <div class="row">
          {ADD.map(([name, added]) => (
            <button type="button" key={name} onClick={() => change([...steps, ...structuredClone(added)])}>+ {name}</button>
          ))}
        </div>
        {error && <p class="problem" role="alert">{error}</p>}
        <div class="row end">
          <small>{used} of {size} bytes used by all macros</small>
          <button type="button" disabled={!draft || busy} onClick={() => setDraft(null)}>Discard</button>
          <button type="button" class="primary" disabled={!draft || !all || !!error || busy} onClick={() => { onSave(all!); setDraft(null); }}>Save to keyboard</button>
        </div>
      </div>
    </section>
  );
}
