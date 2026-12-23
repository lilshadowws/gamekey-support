import { usePresses } from '../presses';
import type { Keyboard } from '../protocol/keyboard';
import type { Legends } from '../protocol/keycodes';
import { Tester } from './Tester';

export function TestPage({ kb, keymap, legends, busy }: { kb: Keyboard; keymap: number[][]; legends: Legends; busy: boolean }) {
  const presses = usePresses(kb, keymap, busy);
  return (
    <div class="test-page">
      <h1>Press every key</h1>
      <Tester presses={presses} keymap={keymap} legends={legends} />
    </div>
  );
}
