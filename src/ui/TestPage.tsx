import { useState } from 'preact/hooks';
import { usePresses } from '../presses';
import type { Keyboard } from '../protocol/keyboard';
import type { Legends } from '../protocol/keycodes';
import { hasSecondLayout, LAYERS_PER_LAYOUT } from '../setup';
import { Tester } from './Tester';

export function TestPage({ kb, keymap, legends, busy }: { kb: Keyboard; keymap: number[][]; legends: Legends; busy: boolean }) {
  const [layout, setLayout] = useState(0);
  const both = hasSecondLayout(keymap);
  const first = both ? layout * LAYERS_PER_LAYOUT : 0;
  const presses = usePresses(kb, keymap, busy, first);
  return (
    <div class="test-page">
      <h1>Press every key</h1>
      {both && (
        <div class="segment" role="group" aria-label="Layout">
          {[0, 1].map((n) => (
            <button type="button" key={n} class={layout === n ? 'on' : ''} aria-pressed={layout === n} onClick={() => setLayout(n)}>Layout {n + 1}</button>
          ))}
        </div>
      )}
      <Tester presses={presses} keymap={keymap} first={first} legends={legends} />
    </div>
  );
}
