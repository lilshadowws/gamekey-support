import type { Legends } from './keycodes';

export type MacroStep =
  | { type: 'text'; text: string }
  | { type: 'tap' | 'down' | 'up'; code: number }
  | { type: 'delay'; ms: number };

export type Macro = MacroStep[];

const PREFIX = 1;
const ACTIONS = { tap: 1, down: 2, up: 3 } as const;
const ACTION_NAMES = ['tap', 'down', 'up'] as const;
const DELAY = 4;
const DELAY_END = 0x7c; // '|'

export class MacroError extends Error {}

function encodeStep(step: MacroStep): number[] {
  if (step.type === 'text') {
    return [...step.text].map((ch) => {
      const c = ch.charCodeAt(0);
      if (ch.length !== 1 || (c < 0x20 && c !== 9 && c !== 10) || c > 0x7e) {
        throw new MacroError(`“${ch}” can't be typed by a macro. Use letters, digits and common symbols.`);
      }
      return c;
    });
  }
  if (step.type === 'delay') {
    const ms = Math.round(step.ms);
    if (!(ms >= 0 && ms <= 9999)) throw new MacroError('Pauses can be 0 to 9999 ms.');
    return [PREFIX, DELAY, ...[...String(ms)].map((d) => d.charCodeAt(0)), DELAY_END];
  }
  if (!(step.type in ACTIONS)) throw new MacroError('Unknown macro step.');
  if (!(step.code >= 1) || step.code > 0xff) throw new MacroError('Pick a key for every step.');
  return [PREFIX, ACTIONS[step.type], step.code];
}

export const encodeMacro = (macro: Macro): number[] => macro.flatMap(encodeStep);

export function decodeMacro(bytes: number[]): Macro {
  const out: Macro = [];
  let i = 0;
  while (i < bytes.length) {
    if (bytes[i] !== PREFIX) {
      const last = out[out.length - 1];
      const ch = String.fromCharCode(bytes[i++]);
      if (last?.type === 'text') last.text += ch;
      else out.push({ type: 'text', text: ch });
      continue;
    }
    const action = bytes[i + 1];
    if (action >= 1 && action <= 3) {
      if (i + 2 < bytes.length) out.push({ type: ACTION_NAMES[action - 1], code: bytes[i + 2] });
      i += 3;
    } else if (action === DELAY) {
      let end = i + 2;
      while (end < bytes.length && bytes[end] !== DELAY_END) end++;
      out.push({ type: 'delay', ms: Number(String.fromCharCode(...bytes.slice(i + 2, end))) || 0 });
      i = end + 1;
    } else {
      i += 2;
    }
  }
  return out;
}

export function encodeMacros(macros: Macro[], bufferSize: number): number[] {
  const out = macros.flatMap((m) => [...encodeMacro(m), 0]);
  if (out.length > bufferSize) {
    throw new MacroError(`Your macros need ${out.length} bytes, but the keyboard only has room for ${bufferSize}.`);
  }
  return out;
}

export function decodeMacros(buffer: number[], count: number): Macro[] {
  const macros: Macro[] = [];
  let start = 0;
  while (macros.length < count) {
    let end = buffer.indexOf(0, start);
    if (end < 0) end = buffer.length;
    macros.push(decodeMacro(buffer.slice(start, end)));
    start = end + 1;
  }
  return macros;
}

// The keyboard "types" US key positions, so with Windows set to German a macro
// holding "z" would print "y". These tables convert between the two.
const US_PLAIN = "`1234567890-=[]\\;',./abcdefghijklmnopqrstuvwxyz";
const US_SHIFT = '~!@#$%^&*()_+{}|:"<>?ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DE_PLAIN = "^1234567890ß´ü+#öä,.-abcdefghijklmnopqrstuvwxzy";
const DE_SHIFT = "°!\"§$%&/()=?`Ü*'ÖÄ;:_ABCDEFGHIJKLMNOPQRSTUVWXZY";
const DE_ALTGR: Record<string, number> = {
  '{': 0x24, '[': 0x25, ']': 0x26, '}': 0x27, '\\': 0x2d, '@': 0x14, '€': 0x08, '~': 0x30, '|': 0x64,
};
const DE_ISO: Record<string, [number, boolean]> = { '<': [0x64, false], '>': [0x64, true] };
const ALTGR = 0xe6;
const SHIFT = 0xe1;

const deToUs = new Map<string, string>();
const usToDe = new Map<string, string>();
for (const [de, us] of [[DE_PLAIN, US_PLAIN], [DE_SHIFT, US_SHIFT]]) {
  [...de].forEach((c, i) => {
    deToUs.set(c, us[i]);
    usToDe.set(us[i], c);
  });
}

/** Turns what the person wants to see typed into steps that produce it on their Windows layout. */
export function toKeyboard(macro: Macro, legends: Legends): Macro {
  if (legends === 'us') return macro;
  const out: Macro = [];
  for (const step of macro) {
    if (step.type !== 'text') {
      out.push(step);
      continue;
    }
    for (const ch of step.text) {
      const us = deToUs.get(ch) ?? (/[\s]/.test(ch) ? ch : undefined);
      const last = out[out.length - 1];
      if (us !== undefined) {
        if (last?.type === 'text') out[out.length - 1] = { type: 'text', text: last.text + us };
        else out.push({ type: 'text', text: us });
      } else if (DE_ALTGR[ch] !== undefined) {
        out.push({ type: 'down', code: ALTGR }, { type: 'tap', code: DE_ALTGR[ch] }, { type: 'up', code: ALTGR });
      } else if (DE_ISO[ch]) {
        const [code, shift] = DE_ISO[ch];
        if (shift) out.push({ type: 'down', code: SHIFT }, { type: 'tap', code }, { type: 'up', code: SHIFT });
        else out.push({ type: 'tap', code });
      } else {
        throw new MacroError(`“${ch}” can't be typed by a macro.`);
      }
    }
  }
  return out;
}

/** The reverse of toKeyboard, for showing macros read from the keyboard. */
export function fromKeyboard(macro: Macro, legends: Legends): Macro {
  if (legends === 'us') return macro;
  const out: Macro = [];
  const push = (text: string) => {
    const last = out[out.length - 1];
    if (last?.type === 'text') out[out.length - 1] = { type: 'text', text: last.text + text };
    else out.push({ type: 'text', text });
  };
  for (let i = 0; i < macro.length; i++) {
    const [a, b, c] = [macro[i], macro[i + 1], macro[i + 2]];
    if (a.type === 'text') {
      push([...a.text].map((ch) => usToDe.get(ch) ?? ch).join(''));
      continue;
    }
    if (a.type === 'down' && b?.type === 'tap' && c?.type === 'up' && a.code === c.code) {
      const table = a.code === ALTGR ? Object.entries(DE_ALTGR) : a.code === SHIFT ? [['>', 0x64] as [string, number]] : [];
      const hit = table.find(([, code]) => code === b.code);
      if (hit) {
        push(hit[0]);
        i += 2;
        continue;
      }
    }
    if (a.type === 'tap' && a.code === 0x64) push('<');
    else out.push(a);
  }
  return out;
}
