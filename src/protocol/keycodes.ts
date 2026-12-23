/** QMK keycodes as numbered by VIA protocol 12, which is what the RB40 speaks. */
export const RANGES = {
  modTap: 0x2000,
  layerTap: 0x4000,
  to: 0x5200,
  momentary: 0x5220,
  defLayer: 0x5240,
  toggle: 0x5260,
  oneShotLayer: 0x5280,
  oneShotMod: 0x52a0,
  tapToggle: 0x52c0,
  macro: 0x7700,
  custom: 0x7e00,
  customMax: 0x7fff,
} as const;

export const KC_NO = 0;
export const KC_TRNS = 1;

export interface KeyInfo {
  code: number;
  label: string;
  title: string;
}

const k = (code: number, label: string, title = label): KeyInfo => ({ code, label, title });

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => k(4 + i, c));
const DIGITS = [...'1234567890'].map((c, i) => k(0x1e + i, c));
const FKEYS = [
  ...Array.from({ length: 12 }, (_, i) => k(0x3a + i, `F${i + 1}`)),
  ...Array.from({ length: 12 }, (_, i) => k(0x68 + i, `F${i + 13}`)),
];
const SYMBOLS = [
  k(0x2d, '-', 'Minus'), k(0x2e, '=', 'Equals'), k(0x2f, '[', 'Left bracket'), k(0x30, ']', 'Right bracket'),
  k(0x31, '\\', 'Backslash'), k(0x32, 'ISO #', 'ISO hash key'), k(0x33, ';', 'Semicolon'), k(0x34, "'", 'Quote'),
  k(0x35, '`', 'Grave accent'), k(0x36, ',', 'Comma'), k(0x37, '.', 'Full stop'), k(0x38, '/', 'Slash'),
  k(0x64, 'ISO \\', 'ISO key next to left Shift'),
];
const EDITING = [
  k(0x29, 'Esc', 'Escape'), k(0x2b, 'Tab'), k(0x39, 'Caps', 'Caps Lock'), k(0x28, 'Enter'),
  k(0x2a, 'Bksp', 'Backspace'), k(0x4c, 'Del', 'Delete'), k(0x2c, 'Space'), k(0x49, 'Ins', 'Insert'),
  k(0x4a, 'Home'), k(0x4d, 'End'), k(0x4b, 'PgUp', 'Page Up'), k(0x4e, 'PgDn', 'Page Down'),
  k(0x50, '←', 'Left arrow'), k(0x52, '↑', 'Up arrow'), k(0x51, '↓', 'Down arrow'), k(0x4f, '→', 'Right arrow'),
  k(0x46, 'PrtSc', 'Print Screen'), k(0x47, 'ScrLk', 'Scroll Lock'), k(0x48, 'Pause'), k(0x65, 'Menu', 'Context menu'),
];
const MODIFIERS = [
  k(0xe0, 'Ctrl', 'Left Ctrl'), k(0xe1, 'Shift', 'Left Shift'), k(0xe2, 'Alt', 'Left Alt'), k(0xe3, 'Win', 'Left Windows'),
  k(0xe4, 'RCtrl', 'Right Ctrl'), k(0xe5, 'RShift', 'Right Shift'), k(0xe6, 'AltGr', 'Right Alt'), k(0xe7, 'RWin', 'Right Windows'),
];
const NUMPAD = [
  k(0x53, 'NumLk', 'Num Lock'), k(0x54, 'Num /'), k(0x55, 'Num *'), k(0x56, 'Num -'), k(0x57, 'Num +'),
  k(0x58, 'Num ⏎', 'Numpad Enter'), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n, i) => k(0x59 + i, `Num ${n}`)),
  k(0x63, 'Num .'), k(0x67, 'Num ='),
];
const MEDIA = [
  k(0xa8, 'Mute'), k(0xaa, 'Vol−', 'Volume down'), k(0xa9, 'Vol+', 'Volume up'), k(0xae, 'Play', 'Play / pause'),
  k(0xac, 'Prev', 'Previous track'), k(0xab, 'Next', 'Next track'), k(0xad, 'Stop', 'Stop playback'),
  k(0xbc, 'Rewind'), k(0xbb, 'Fast fwd', 'Fast forward'), k(0xbe, 'Bright−', 'Screen brightness down'),
  k(0xbd, 'Bright+', 'Screen brightness up'), k(0xb2, 'Calc', 'Calculator'), k(0xb1, 'Mail'),
  k(0xb3, 'My PC', 'File manager'), k(0xb4, 'Search', 'Web search'), k(0xb5, 'Browser', 'Browser home'),
  k(0xb6, 'Back', 'Browser back'), k(0xb7, 'Forward', 'Browser forward'), k(0xb9, 'Refresh', 'Browser refresh'),
  k(0xa5, 'Power', 'System power'), k(0xa6, 'Sleep', 'System sleep'), k(0xa7, 'Wake', 'System wake'),
];
const MOUSE: KeyInfo[] = [
  k(0xd1, 'Click', 'Left mouse click'), k(0xd2, 'R-click', 'Right mouse click'), k(0xd3, 'M-click', 'Middle mouse click'),
  k(0xd4, 'Mouse 4', 'Mouse button 4 (back)'), k(0xd5, 'Mouse 5', 'Mouse button 5 (forward)'),
  k(0xcd, 'Ms ↑', 'Move mouse up'), k(0xce, 'Ms ↓', 'Move mouse down'), k(0xcf, 'Ms ←', 'Move mouse left'),
  k(0xd0, 'Ms →', 'Move mouse right'), k(0xd9, 'Whl ↑', 'Scroll up'), k(0xda, 'Whl ↓', 'Scroll down'),
  k(0xdb, 'Whl ←', 'Scroll left'), k(0xdc, 'Whl →', 'Scroll right'),
];
const LIGHT_NAMES: [string, string][] = [
  ['RGB', 'RGB on / off'], ['RGB →', 'Next light effect'], ['RGB ←', 'Previous light effect'],
  ['Hue+', 'Hue up'], ['Hue−', 'Hue down'], ['Sat+', 'Saturation up'], ['Sat−', 'Saturation down'],
  ['Light+', 'Lighting brighter'], ['Light−', 'Lighting dimmer'], ['Speed+', 'Effect faster'], ['Speed−', 'Effect slower'],
];
const LIGHTS = LIGHT_NAMES.map(([label, title], i) => k(0x7820 + i, label, title));

/**
 * The maker's own keycodes. The guesses come from lining up the keyboard's Fn
 * layer with the layout picture in the shop listing. None is confirmed, so the
 * names carry a question mark.
 */
const guess = (code: number, label: string, what: string) => k(code, `${label}?`, `Maker's function ${code - 0x7e00}, probably ${what} (not confirmed)`);
const BOARD = [
  guess(0x7e00, 'Wired', 'use the USB cable'), guess(0x7e02, '2.4G', 'use the 2.4 GHz receiver'),
  guess(0x7e01, 'BT 1', 'Bluetooth device 1'), guess(0x7e04, 'BT 2', 'Bluetooth device 2'), guess(0x7e05, 'BT 3', 'Bluetooth device 3'),
  ...[8, 10, 11].map((n) => k(0x7e00 + n, `Kb ${n}`, `Maker's function ${n} (purpose unknown)`)),
];

export interface KeyGroup {
  name: string;
  hint?: string;
  keys: KeyInfo[];
}

/** Which letters the PC prints for the same keys. */
export type Legends = 'us' | 'de';

/** What the same physical codes print when Windows is set to German. */
const GERMAN: Record<number, string> = {
  0x1c: 'Z', 0x1d: 'Y', 0x2d: 'ß', 0x2e: '´', 0x2f: 'Ü', 0x30: '+', 0x31: '#', 0x32: '#',
  0x33: 'Ö', 0x34: 'Ä', 0x35: '^', 0x38: '-', 0x64: '<',
};

/** What holding a layer key is called. Each layout has three layers: main, Fn and Fn 2. */
export function layerLabel(layer: number): string {
  return ['', 'Fn', 'Fn 2', '', 'Fn (L2)', 'Fn 2 (L2)'][layer] || `Layer ${layer}`;
}

/** The part of a key that acts on a tap, if it can be combined with a layer on hold. */
export function tapPart(code: number): number | null {
  const tap = code >= RANGES.modTap && code < RANGES.layerTap + 0x1000 ? code & 0xff : code;
  return tap >= 4 && tap <= 0xff ? tap : null;
}

export function keyGroups(layerCount: number, macroCount: number): KeyGroup[] {
  const r = RANGES;
  const layers = Array.from({ length: layerCount }, (_, i) => i);
  return [
    { name: 'Basic', keys: [...LETTERS, ...DIGITS, ...SYMBOLS, ...EDITING, ...MODIFIERS] },
    { name: 'F-keys', keys: [...FKEYS, ...NUMPAD] },
    { name: 'Media', keys: [...MEDIA, ...MOUSE] },
    {
      name: 'Layers',
      hint: 'Fn: while held. Toggle: on and off. Go to: switch and stay.',
      keys: [
        ...layers.map((n) => k(r.momentary + n, layerLabel(n), `Layer ${n} while held, MO(${n})`)),
        ...layers.map((n) => k(r.toggle + n, `Toggle ${n}`, `Turn layer ${n} on or off, TG(${n})`)),
        ...layers.map((n) => k(r.to + n, `Go to ${n}`, `Switch to layer ${n}, TO(${n})`)),
        ...layers.map((n) => k(r.oneShotLayer + n, `Once ${n}`, `Layer ${n} for the next key, OSL(${n})`)),
      ],
    },
    { name: 'Lights', keys: LIGHTS },
    {
      name: 'Macros',
      hint: 'Build them on the Macros page.',
      keys: Array.from({ length: macroCount }, (_, i) => k(r.macro + i, `M${i}`, `Macro ${i}`)),
    },
    { name: 'Board', hint: 'Built-in functions of the RB40. A question mark means the name is a guess.', keys: BOARD },
  ];
}

const MOD_NAMES = ['Ctrl', 'Shift', 'Alt', 'Win'];

/** QMK packs modifiers as four bits plus a "right hand" bit. */
export function modNames(mods: number): string {
  const right = (mods & 0x10) !== 0;
  return MOD_NAMES.filter((_, i) => mods & (1 << i))
    .map((n) => (right ? (n === 'Alt' ? 'AltGr' : `R${n}`) : n))
    .join('+');
}

const STATIC = new Map<number, KeyInfo>();
for (const list of [LETTERS, DIGITS, SYMBOLS, EDITING, MODIFIERS, FKEYS, NUMPAD, MEDIA, MOUSE, LIGHTS, BOARD]) {
  for (const key of list) STATIC.set(key.code, key);
}

export interface Described {
  /** Short text for the keycap. */
  label: string;
  /** Second line for keys that do something else when held. */
  hold?: string;
  title: string;
}

const hex = (code: number) => `0x${code.toString(16).toUpperCase().padStart(4, '0')}`;
const within = (code: number, base: number, size: number) => code >= base && code < base + size;

export function describe(code: number, legends: Legends): Described {
  if (code === KC_NO) return { label: '', title: 'Does nothing' };
  if (code === KC_TRNS) return { label: '▽', title: 'Uses the key from the layer below' };
  if (legends === 'de' && GERMAN[code]) return { label: GERMAN[code], title: `${GERMAN[code]} (German layout)` };
  const known = STATIC.get(code);
  if (known) return known;

  const r = RANGES;
  if (code > 0xff && code <= 0x1fff) {
    const base = describe(code & 0xff, legends);
    const mods = modNames(code >> 8);
    return { label: `${mods}+${base.label}`, title: `${mods} + ${base.title}` };
  }
  if (within(code, r.modTap, 0x2000)) {
    const base = describe(code & 0xff, legends);
    const mods = modNames((code >> 8) & 0x1f);
    return { label: base.label, hold: mods, title: `Tap: ${base.title}. Hold: ${mods}` };
  }
  if (within(code, r.layerTap, 0x1000)) {
    const base = describe(code & 0xff, legends);
    const layer = (code >> 8) & 0xf;
    return { label: base.label, hold: layerLabel(layer), title: `Tap: ${base.title}. Hold: ${layerLabel(layer)}` };
  }
  if (within(code, r.momentary, 32)) {
    const n = code - r.momentary;
    return { label: layerLabel(n), title: `${layerLabel(n)} while held (layer ${n})` };
  }
  if (code === r.to || code === r.to + 3) {
    const n = code === r.to ? 1 : 2;
    return { label: `Layout ${n}`, title: `Switch to layout ${n}` };
  }
  const layered: [number, string, string][] = [
    [r.toggle, 'Toggle', 'Turn layer # on or off'],
    [r.to, 'Go to', 'Switch to layer # only'],
    [r.oneShotLayer, 'Once', 'Layer # for the next key'],
    [r.defLayer, 'Base', 'Make layer # the base layout'],
    [r.tapToggle, 'TT', 'Layer # while held, tap five times to lock'],
  ];
  for (const [base, label, title] of layered) {
    if (within(code, base, 32)) {
      const n = code - base;
      return { label: `${label} ${n}`, title: title.replace('#', String(n)) };
    }
  }
  if (within(code, r.oneShotMod, 32)) {
    const mods = modNames(code - r.oneShotMod);
    return { label: `Once ${mods}`, title: `${mods} for the next key` };
  }
  if (within(code, r.macro, 128)) {
    const n = code - r.macro;
    return { label: `M${n}`, title: `Macro ${n}` };
  }
  if (code >= r.custom && code <= r.customMax) {
    return { label: `Kb ${code - r.custom}`, title: `Keyboard function ${code - r.custom} (${hex(code)})` };
  }
  return { label: hex(code), title: `Keycode ${hex(code)}` };
}

/** Points a layer key at another layer. Returns other keycodes unchanged. */
export function moveLayerKey(code: number, move: (layer: number) => number): number {
  const r = RANGES;
  if (within(code, r.layerTap, 0x1000)) return (code & 0xf0ff) | (move((code >> 8) & 0xf) << 8);
  if (within(code, 0x5000, 0x200)) return 0x5000 | (move((code - 0x5000) >> 5) << 5) | (code & 0x1f);
  for (const base of [r.momentary, r.toggle, r.to, r.oneShotLayer, r.defLayer, r.tapToggle, 0x52e0]) {
    if (within(code, base, 32)) return base + move(code - base);
  }
  return code;
}

export const withMods = (mods: number, key: number) => (mods << 8) | (key & 0xff);
export const modTap = (mods: number, key: number) => RANGES.modTap | (mods << 8) | (key & 0xff);
export const layerTap = (layer: number, key: number) => RANGES.layerTap | (layer << 8) | (key & 0xff);

/** Plain keys that can sit inside a shortcut, a tap-hold key or a macro. */
export const PLAIN_KEYS: KeyInfo[] = [...LETTERS, ...DIGITS, ...SYMBOLS, ...EDITING, ...FKEYS, ...NUMPAD, ...MEDIA];
export const MACRO_KEYS: KeyInfo[] = [...MODIFIERS, ...PLAIN_KEYS];
