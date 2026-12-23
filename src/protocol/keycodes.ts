/**
 * QMK keycodes. Three numbering schemes are in the wild, depending on the
 * firmware's age; everything else in the app works with raw 16-bit values.
 */
export type Scheme = 'legacy' | 'v11' | 'modern';

export interface Ranges {
  modTap: number;
  layerTap: number;
  layerMod: number;
  layerModShift: number;
  to: number;
  momentary: number;
  defLayer: number;
  toggle: number;
  oneShotLayer: number;
  oneShotMod: number;
  tapToggle: number;
  macro: number;
  macroCount: number;
  custom: number;
  customMax: number;
}

const RANGES: Record<Scheme, Ranges> = {
  legacy: {
    modTap: 0x6000, layerTap: 0x4000, layerMod: 0x5900, layerModShift: 4, to: 0x5010, momentary: 0x5100,
    defLayer: 0x5200, toggle: 0x5300, oneShotLayer: 0x5400, oneShotMod: 0x5500, tapToggle: 0x5800,
    macro: 0x5f12, macroCount: 16, custom: 0x5f80, customMax: 0x5f8f,
  },
  v11: {
    modTap: 0x2000, layerTap: 0x4000, layerMod: 0x5000, layerModShift: 5, to: 0x5200, momentary: 0x5220,
    defLayer: 0x5240, toggle: 0x5260, oneShotLayer: 0x5280, oneShotMod: 0x52a0, tapToggle: 0x52c0,
    macro: 0x7702, macroCount: 16, custom: 0x7f00, customMax: 0x7fff,
  },
  modern: {
    modTap: 0x2000, layerTap: 0x4000, layerMod: 0x5000, layerModShift: 5, to: 0x5200, momentary: 0x5220,
    defLayer: 0x5240, toggle: 0x5260, oneShotLayer: 0x5280, oneShotMod: 0x52a0, tapToggle: 0x52c0,
    macro: 0x7700, macroCount: 128, custom: 0x7e00, customMax: 0x7fff,
  },
};

export const ranges = (scheme: Scheme): Ranges => RANGES[scheme];

export function schemeFor(viaProtocol: number, vialProtocol: number): Scheme {
  if (vialProtocol >= 6) return 'modern';
  if (vialProtocol >= 0) return 'legacy';
  if (viaProtocol >= 12) return 'modern';
  return viaProtocol === 11 ? 'v11' : 'legacy';
}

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
const MOUSE_NEW: KeyInfo[] = [
  k(0xd1, 'Click', 'Left mouse click'), k(0xd2, 'R-click', 'Right mouse click'), k(0xd3, 'M-click', 'Middle mouse click'),
  k(0xd4, 'Mouse 4', 'Mouse button 4 (back)'), k(0xd5, 'Mouse 5', 'Mouse button 5 (forward)'),
  k(0xcd, 'Ms ↑', 'Move mouse up'), k(0xce, 'Ms ↓', 'Move mouse down'), k(0xcf, 'Ms ←', 'Move mouse left'),
  k(0xd0, 'Ms →', 'Move mouse right'), k(0xd9, 'Whl ↑', 'Scroll up'), k(0xda, 'Whl ↓', 'Scroll down'),
  k(0xdb, 'Whl ←', 'Scroll left'), k(0xdc, 'Whl →', 'Scroll right'),
];
const MOUSE_LEGACY: KeyInfo[] = MOUSE_NEW.map((m) => {
  // Older firmware packs the same keys at 0xF0: moves, five buttons, then the wheel.
  const code = m.code <= 0xd0 ? m.code + 0x23 : m.code <= 0xd5 ? m.code + 0x23 : m.code + 0x20;
  return { ...m, code };
});

const LIGHT_NAMES: [string, string][] = [
  ['RGB', 'RGB on / off'], ['RGB →', 'Next light effect'], ['RGB ←', 'Previous light effect'],
  ['Hue+', 'Hue up'], ['Hue−', 'Hue down'], ['Sat+', 'Saturation up'], ['Sat−', 'Saturation down'],
  ['Light+', 'Lighting brighter'], ['Light−', 'Lighting dimmer'], ['Speed+', 'Effect faster'], ['Speed−', 'Effect slower'],
];
const lights = (base: number, suffix = '') => LIGHT_NAMES.map(([l, t], i) => k(base + i, l, t + suffix));

const WIRELESS = [
  k(0x7784, 'USB', 'Use the USB cable'), k(0x7785, '2.4G', 'Use the 2.4 GHz receiver'),
  k(0x7786, 'BT', 'Use Bluetooth'), k(0x7781, 'Conn →', 'Next connection'),
  k(0x7793, 'BT 1', 'Bluetooth device 1'), k(0x7794, 'BT 2', 'Bluetooth device 2'), k(0x7795, 'BT 3', 'Bluetooth device 3'),
  k(0x7792, 'Unpair', 'Forget the Bluetooth pairing'),
];

export interface KeyGroup {
  name: string;
  hint?: string;
  keys: KeyInfo[];
}

export interface KeyContext {
  scheme: Scheme;
  layerCount: number;
  macroCount: number;
  /** Names for the keyboard maker's own keycodes, by raw value. */
  custom: Map<number, KeyInfo>;
  legends: Legends;
}

export type Legends = 'us' | 'de';

/** What the same physical codes print when Windows is set to German. */
const GERMAN: Record<number, string> = {
  0x1c: 'Z', 0x1d: 'Y', 0x2d: 'ß', 0x2e: '´', 0x2f: 'Ü', 0x30: '+', 0x31: '#', 0x32: '#',
  0x33: 'Ö', 0x34: 'Ä', 0x35: '^', 0x38: '-', 0x64: '<',
};

const lightKeys = (scheme: Scheme): KeyInfo[] => {
  if (scheme === 'legacy') return lights(0x5cc2);
  if (scheme === 'v11') return lights(0x7820);
  // Newer firmware can treat per-key LEDs and underglow separately.
  return [
    ...lights(0x7820),
    ...[0x7842, 0x7843, 0x7844, 0x7845, 0x7846, 0x7847, 0x7848, 0x7849, 0x784a, 0x784b, 0x784c].map((code, i) =>
      k(code, `Key ${LIGHT_NAMES[i][0]}`, `${LIGHT_NAMES[i][1]} (per-key LEDs)`)),
  ];
};

export function keyGroups(ctx: KeyContext): KeyGroup[] {
  const r = ranges(ctx.scheme);
  const layers = Array.from({ length: ctx.layerCount }, (_, i) => i);
  const groups: KeyGroup[] = [
    { name: 'Basic', keys: [...LETTERS, ...DIGITS, ...SYMBOLS, ...EDITING, ...MODIFIERS] },
    { name: 'F-keys & numpad', keys: [...FKEYS, ...NUMPAD] },
    { name: 'Media & mouse', keys: [...MEDIA, ...(ctx.scheme === 'legacy' ? MOUSE_LEGACY : MOUSE_NEW)] },
    {
      name: 'Layers',
      hint: 'Hold: active while pressed. Toggle: on until pressed again. Base: switches the whole layout.',
      keys: [
        ...layers.map((n) => k(r.momentary + n, `Hold ${n}`, `Layer ${n} while held, MO(${n})`)),
        ...layers.map((n) => k(r.toggle + n, `Toggle ${n}`, `Turn layer ${n} on or off, TG(${n})`)),
        ...layers.map((n) => k(r.to + n, `Go to ${n}`, `Switch to layer ${n} only, TO(${n})`)),
        ...layers.map((n) => k(r.oneShotLayer + n, `Once ${n}`, `Layer ${n} for the next key, OSL(${n})`)),
        ...layers.map((n) => k(r.defLayer + n, `Base ${n}`, `Make layer ${n} the base layout, DF(${n})`)),
      ],
    },
    { name: 'Lighting', keys: lightKeys(ctx.scheme) },
  ];
  if (ctx.macroCount > 0) {
    groups.push({
      name: 'Macros',
      hint: 'Record what each macro does on the Macros page.',
      keys: Array.from({ length: Math.min(ctx.macroCount, r.macroCount) }, (_, i) => k(r.macro + i, `M${i}`, `Macro ${i}`)),
    });
  }
  const board = [...ctx.custom.values()];
  if (ctx.scheme === 'modern') board.push(...WIRELESS);
  if (board.length) {
    groups.push({ name: 'Keyboard', hint: 'Functions of the keyboard itself, such as Bluetooth and 2.4G.', keys: board });
  }
  return groups;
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
for (const list of [LETTERS, DIGITS, SYMBOLS, EDITING, MODIFIERS, FKEYS, NUMPAD, MEDIA]) {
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

export function describe(code: number, ctx: KeyContext): Described {
  if (code === KC_NO) return { label: '', title: 'Does nothing' };
  if (code === KC_TRNS) return { label: '▽', title: 'Uses the key from the layer below' };
  const custom = ctx.custom.get(code);
  if (custom) return custom;
  if (ctx.legends === 'de' && GERMAN[code]) return { label: GERMAN[code], title: `${GERMAN[code]} (German layout)` };
  const known = STATIC.get(code);
  if (known) return known;

  const r = ranges(ctx.scheme);
  if (code <= 0xff) {
    const mouse = (ctx.scheme === 'legacy' ? MOUSE_LEGACY : MOUSE_NEW).find((m) => m.code === code);
    return mouse ?? { label: hex(code), title: `Keycode ${hex(code)}` };
  }
  if (code <= 0x1fff) {
    const base = describe(code & 0xff, ctx);
    const mods = modNames(code >> 8);
    return { label: `${mods}+${base.label}`, title: `${mods} + ${base.title}` };
  }
  if (within(code, r.modTap, 0x2000)) {
    const base = describe(code & 0xff, ctx);
    const mods = modNames((code >> 8) & 0x1f);
    return { label: base.label, hold: mods, title: `Tap: ${base.title}. Hold: ${mods}` };
  }
  if (within(code, r.layerTap, 0x1000)) {
    const base = describe(code & 0xff, ctx);
    const layer = (code >> 8) & 0xf;
    return { label: base.label, hold: `Layer ${layer}`, title: `Tap: ${base.title}. Hold: layer ${layer}` };
  }
  const layered: [number, string, string][] = [
    [r.momentary, 'Hold', 'Layer # while held'],
    [r.toggle, 'Toggle', 'Turn layer # on or off'],
    [r.to, 'Go to', 'Switch to layer # only'],
    [r.oneShotLayer, 'Once', 'Layer # for the next key'],
    [r.defLayer, 'Base', 'Make layer # the base layout'],
    [r.tapToggle, 'TT', 'Layer # while held, tap five times to lock'],
  ];
  for (const [base, label, title] of layered) {
    const size = ctx.scheme === 'legacy' && base === r.to ? 16 : 32;
    if (within(code, base, size)) {
      const n = code - base;
      return { label: `${label} ${n}`, title: title.replace('#', String(n)) };
    }
  }
  if (within(code, r.oneShotMod, 32)) {
    const mods = modNames(code - r.oneShotMod);
    return { label: `Once ${mods}`, title: `${mods} for the next key` };
  }
  if (within(code, r.macro, r.macroCount)) {
    const n = code - r.macro;
    return { label: `M${n}`, title: `Macro ${n}` };
  }
  const light = lightKeys(ctx.scheme).find((l) => l.code === code);
  if (light) return light;
  if (ctx.scheme === 'modern') {
    const wireless = WIRELESS.find((w) => w.code === code);
    if (wireless) return wireless;
    if (within(code, 0x5700, 0x100)) return { label: `TD ${code - 0x5700}`, title: `Tap dance ${code - 0x5700}` };
    if (within(code, 0x52e0, 32)) {
      return { label: `Base ${code - 0x52e0}*`, title: `Make layer ${code - 0x52e0} the base layout, remembered after unplugging` };
    }
  }
  if (code >= r.custom && code <= r.customMax) {
    return { label: `Kb ${code - r.custom}`, title: `Keyboard function ${code - r.custom} (${hex(code)})` };
  }
  return { label: hex(code), title: `Keycode ${hex(code)}` };
}

/** The layer a keycode points at, or null when it isn't a layer key. */
export function layerTarget(code: number, scheme: Scheme): { layer: number; withLayer: (n: number) => number } | null {
  const r = ranges(scheme);
  if (within(code, r.layerTap, 0x1000)) {
    return { layer: (code >> 8) & 0xf, withLayer: (n) => (code & 0xf0ff) | (n << 8) };
  }
  const modBits = r.layerModShift;
  if (within(code, r.layerMod, scheme === 'legacy' ? 0x100 : 0x200)) {
    const mask = (1 << modBits) - 1;
    return {
      layer: (code - r.layerMod) >> modBits,
      withLayer: (n) => r.layerMod | (n << modBits) | ((code - r.layerMod) & mask),
    };
  }
  const bases = [r.momentary, r.toggle, r.to, r.oneShotLayer, r.defLayer, r.tapToggle];
  if (scheme === 'modern') bases.push(0x52e0);
  for (const base of bases) {
    const size = scheme === 'legacy' && base === r.to ? 16 : 32;
    if (within(code, base, size)) return { layer: code - base, withLayer: (n) => base + n };
  }
  return null;
}

export const withMods = (mods: number, key: number) => (mods << 8) | (key & 0xff);
export const modTap = (mods: number, key: number, s: Scheme) => ranges(s).modTap | (mods << 8) | (key & 0xff);
export const layerTap = (layer: number, key: number, s: Scheme) => ranges(s).layerTap | (layer << 8) | (key & 0xff);

/** Plain keys that can sit inside a shortcut, a tap-hold key or a macro. */
export const PLAIN_KEYS: KeyInfo[] = [...LETTERS, ...DIGITS, ...SYMBOLS, ...EDITING, ...FKEYS, ...NUMPAD, ...MEDIA];
export const MACRO_KEYS: KeyInfo[] = [...MODIFIERS, ...PLAIN_KEYS];
