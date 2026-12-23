import type { Presses } from '../presses';
import { describe, type Legends } from '../protocol/keycodes';
import { KEYS } from '../rb40';
import { LAYER_NAMES, LAYERS_PER_LAYOUT } from '../setup';
import { Board } from './Board';

interface Props {
  presses: Presses;
  keymap: number[][];
  legends: Legends;
  /** Main layer of the layout to show. */
  first?: number;
}

export function Tester({ presses, keymap, legends, first = 0 }: Props) {
  const { lit, tested, last, reset } = presses;
  const pressed = last && describe(keymap[last.layer][last.index], legends);
  const done = tested.size >= KEYS.length;
  return (
    <section class="tester" aria-label="Key tester">
      <div class={lit.size ? 'lcd on' : 'lcd'} role="status">
        <span class="lcd-key">{pressed ? pressed.label || 'No function' : 'Press a key'}</span>
        <span class="lcd-info">
          {done ? 'All keys work!' : `${tested.size}/${KEYS.length} tested`}
          {last && last.layer % LAYERS_PER_LAYOUT > 0 && ` · ${LAYER_NAMES[last.layer % LAYERS_PER_LAYOUT]}`}
        </span>
      </div>
      <Board codes={keymap[first]} legends={legends} lit={lit} tested={tested} label="Your keyboard. Keys light up as you press them." />
      <button type="button" class="ghost" disabled={!tested.size} onClick={reset}>Start over</button>
    </section>
  );
}
