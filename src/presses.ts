import { useEffect, useRef, useState } from 'preact/hooks';
import type { Keyboard } from './protocol/keyboard';
import { usbCode } from './ui/physical';

export interface Press {
  layer: number;
  /** More than one when the PC can't tell them apart, such as two Space keys. */
  indexes: number[];
}

/** Finds which keys could have sent a USB code, starting from the main layer. */
export function findPress(keymap: number[][], usb: number): Press | null {
  const sends = (code: number) =>
    code === usb || (code > 0xff && code < 0x5000 && (code & 0xff) === usb);
  for (let layer = 0; layer < keymap.length; layer++) {
    const indexes = keymap[layer].flatMap((code, i) => (sends(code) ? [i] : []));
    if (indexes.length) return { layer, indexes };
  }
  return null;
}

/**
 * The keyboard can report its switches directly, which is exact and includes
 * keys that send nothing to the PC. Not every firmware answers truthfully, so
 * its report is used only after it has agreed with a key press the PC saw.
 */
export class SwitchTrust {
  trusted = false;
  private expected: { index: number; polls: number } | null = null;
  private misses = 0;

  get rejected() {
    return this.misses >= 4;
  }

  pcSaw(press: Press) {
    if (!this.trusted && press.layer === 0 && press.indexes.length === 1) this.expected = { index: press.indexes[0], polls: 5 };
  }

  report(down: Set<number>) {
    if (this.trusted || !this.expected) return;
    // More keys than fingers means the report isn't a list of switches.
    if (down.has(this.expected.index) && down.size <= 10) this.trusted = true;
    else if (--this.expected.polls <= 0) {
      this.misses++;
      this.expected = null;
    }
  }
}

const FLASH_MS = 140;
const POLL_MS = 15;

export interface Presses {
  lit: Set<number>;
  tested: Set<number>;
  last: { layer: number; index: number } | null;
  reset: () => void;
}

export function usePresses(kb: Keyboard, keymap: number[][], busy: boolean, onPress?: (index: number) => void): Presses {
  const [lit, setLit] = useState<Set<number>>(new Set());
  const [tested, setTested] = useState<Set<number>>(new Set());
  const [last, setLast] = useState<Presses['last']>(null);
  const live = useRef({ keymap, busy, onPress });
  live.current = { keymap, busy, onPress };

  useEffect(() => {
    const trust = new SwitchTrust();
    const held = new Map<string, Press>();
    const releases = new Map<number, number>();
    let switches = new Set<number>();
    let stopped = false;

    const press = ({ layer, indexes }: Press) => {
      indexes.forEach((i) => clearTimeout(releases.get(i)));
      setLit((s) => new Set([...s, ...indexes]));
      setTested((s) => new Set([...s, ...indexes]));
      setLast({ layer, index: indexes[0] });
      live.current.onPress?.(indexes[0]);
    };
    // Tap-hold keys go down and up in one instant, so keep them lit long enough to see.
    const release = (indexes: number[]) =>
      indexes.forEach((i) =>
        releases.set(i, window.setTimeout(() => setLit((s) => new Set([...s].filter((n) => n !== i))), FLASH_MS)),
      );

    const onDown = (e: KeyboardEvent) => {
      const idle = document.activeElement === document.body || document.activeElement === null;
      // Stops Space from scrolling and Tab from wandering off, but leaves text fields and keyboard navigation alone.
      if (idle) e.preventDefault();
      const usb = usbCode(e.code);
      const found = usb === undefined ? null : findPress(live.current.keymap, usb);
      if (e.repeat || !found) return;
      trust.pcSaw(found);
      if (trust.trusted) return;
      held.set(e.code, found);
      press(found);
    };
    const onUp = (e: KeyboardEvent) => {
      const found = held.get(e.code);
      held.delete(e.code);
      if (found) release(found.indexes);
    };
    const onBlur = () => {
      held.clear();
      setLit(new Set());
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', onBlur);

    const poll = async () => {
      while (!stopped && !trust.rejected) {
        if (!live.current.busy) {
          const down = await kb.readSwitches().catch(() => null);
          if (stopped) return;
          if (!down) {
            // Back to the key presses the PC sees.
            trust.trusted = false;
            release([...switches]);
            return;
          }
          trust.report(down);
          if (trust.trusted) {
            const before = switches;
            [...down].filter((i) => !before.has(i)).forEach((i) => press({ layer: 0, indexes: [i] }));
            release([...before].filter((i) => !down.has(i)));
            switches = down;
          }
        }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    };
    void poll();

    return () => {
      stopped = true;
      releases.forEach((t) => clearTimeout(t));
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [kb]);

  return { lit, tested, last, reset: () => { setTested(new Set()); setLast(null); } };
}
