import type { Keyboard, Knob, Lighting } from './protocol/keyboard';
import { moveLayerKey, RANGES } from './protocol/keycodes';
import { encodeMacros, type Macro } from './protocol/macros';
import { KEY_COUNT, RB40 } from './rb40';

/** Everything the app can change on the keyboard. */
export interface Setup {
  keymap: number[][];
  knob: Knob[];
  macros: Macro[];
  lighting: Lighting;
}

export interface SavedSetup {
  id: string;
  name: string;
  savedAt: string;
  /** The automatic backup of how the keyboard was before the app touched it. */
  original?: boolean;
  setup: Setup;
}

export async function readSetup(kb: Keyboard): Promise<Setup> {
  const keymap = await kb.readKeymap();
  const knob: Knob[] = [];
  for (let l = 0; l < RB40.layers; l++) knob.push(await kb.readKnob(l));
  return { keymap, knob, macros: await kb.readMacros(), lighting: await kb.readLighting() };
}

/**
 * Makes the keyboard match `target`. It reads the keyboard first and writes
 * only what differs, so an interrupted run can simply be repeated.
 */
export async function applySetup(kb: Keyboard, target: Setup, onProgress: (done: number, total: number) => void = () => {}): Promise<Setup> {
  const now = await readSetup(kb);
  const jobs: (() => Promise<void>)[] = [];
  // Macros first: keys that use them are written after they exist.
  if (JSON.stringify(now.macros) !== JSON.stringify(target.macros)) jobs.push(() => kb.writeMacros(target.macros));
  target.keymap.forEach((layer, l) =>
    layer.forEach((code, i) => {
      if (now.keymap[l][i] !== code) jobs.push(() => kb.writeKey(l, i, code));
    }),
  );
  target.knob.forEach((knob, l) => {
    for (const side of ['left', 'right'] as const) {
      if (now.knob[l][side] !== knob[side]) jobs.push(() => kb.writeKnob(l, side, knob[side]));
    }
  });
  if (JSON.stringify(now.lighting) !== JSON.stringify(target.lighting)) jobs.push(() => kb.writeLighting(target.lighting));
  // Always save: the lights may already match without having been stored.
  jobs.push(() => kb.saveLighting());
  let done = 0;
  onProgress(0, jobs.length);
  for (const job of jobs) {
    await job();
    onProgress(++done, jobs.length);
  }
  return readSetup(kb);
}

// Two layouts on the keyboard -------------------------------------------------
//
// The six layers are used as two sets of three: 0-2 for layout 1 and 3-5 for
// layout 2. Each set has its own Fn layers, so the two never share a key.

export const LAYERS_PER_LAYOUT = 3;
export const LAYER_NAMES = ['Main', 'Fn', 'Fn 2'];

export const layoutOf = (layer: number) => Math.floor(layer / LAYERS_PER_LAYOUT);

export function layerName(layer: number): string {
  return `Layout ${layoutOf(layer) + 1} ${LAYER_NAMES[layer % LAYERS_PER_LAYOUT]}`;
}

export const hasSecondLayout = (keymap: number[][]) => keymap.slice(LAYERS_PER_LAYOUT).some((l) => l.some((c) => c > 1));

/** Where the key that jumps to the other layout sits, or null when there is none. */
export function switchKeys(keymap: number[][]): { toSecond: [number, number] | null; toFirst: [number, number] | null } {
  const find = (from: number, target: number): [number, number] | null => {
    for (let l = from; l < from + LAYERS_PER_LAYOUT; l++) {
      const i = keymap[l].indexOf(RANGES.to + target);
      if (i >= 0) return [l, i];
    }
    return null;
  };
  return { toSecond: find(0, LAYERS_PER_LAYOUT), toFirst: find(LAYERS_PER_LAYOUT, 0) };
}

/** A layout's three layers, with its Fn keys pointing at layers 3-5 instead of 0-2. */
const asSecond = (layers: number[][]) =>
  layers.slice(0, LAYERS_PER_LAYOUT).map((l) =>
    l.map((c) => moveLayerKey(c, (n) => (n < LAYERS_PER_LAYOUT ? n + LAYERS_PER_LAYOUT : n))),
  );

const withSwitch = (keymap: number[][], layer: number, index: number) => {
  keymap[layer][index] = RANGES.to + LAYERS_PER_LAYOUT;
  keymap[layer + LAYERS_PER_LAYOUT][index] = RANGES.to;
  return keymap;
};

/**
 * Copies layout 1 into layout 2 and puts a switch key on the Fn layer of each,
 * in the same place, so the same press toggles back and forth.
 */
export function withSecondLayout(keymap: number[][], switchIndex: number): number[][] {
  return withSwitch([...keymap.slice(0, LAYERS_PER_LAYOUT).map((l) => [...l]), ...asSecond(keymap)], 1, switchIndex);
}

/**
 * Puts another setup's layout 1 beside the first one's, as layout 2. One key, in
 * the same place on both main layers, jumps between them. Lights and macros stay
 * the first one's.
 */
export function joinLayouts(first: Setup, second: Setup, switchIndex: number): Setup {
  return {
    ...first,
    keymap: withSwitch([...first.keymap.slice(0, LAYERS_PER_LAYOUT).map((l) => [...l]), ...asSecond(second.keymap)], 0, switchIndex),
    knob: [
      ...first.knob.slice(0, LAYERS_PER_LAYOUT),
      ...asSecond(second.knob.map((k) => [k.left, k.right])).map(([left, right]) => ({ left, right })),
    ],
  };
}

// Files -----------------------------------------------------------------------

const FORMAT = 'rb40-studio-setup';

export function toFile(saved: SavedSetup): string {
  return JSON.stringify({ format: FORMAT, version: 1, name: saved.name, savedAt: saved.savedAt, setup: saved.setup }, null, 1);
}

const isInt = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** Reads a setup file, refusing anything that could write nonsense to the keyboard. */
export function fromFile(text: string, macroCount: number, macroSize: number): { name: string; setup: Setup } {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a setup saved by this app.');
  }
  const s = data?.setup;
  if (data?.format !== FORMAT || data.version !== 1 || !s) throw new Error('That file is not a setup saved by this app.');
  const good =
    Array.isArray(s.keymap) && s.keymap.length === RB40.layers &&
    s.keymap.every((l: unknown) => Array.isArray(l) && l.length === KEY_COUNT && l.every((c) => isInt(c, 0xffff))) &&
    Array.isArray(s.knob) && s.knob.length === RB40.layers &&
    s.knob.every((n: any) => isInt(n?.left, 0xffff) && isInt(n?.right, 0xffff)) &&
    Array.isArray(s.macros) && s.macros.length === macroCount && s.macros.every((m: unknown) => Array.isArray(m)) &&
    ['brightness', 'effect', 'speed', 'hue', 'sat'].every((f) => isInt(s.lighting?.[f], 255));
  if (!good) throw new Error('That setup file is damaged or made for a different keyboard.');
  try {
    encodeMacros(s.macros, macroSize);
  } catch {
    throw new Error('The macros in that setup file are damaged.');
  }
  const { keymap, knob, macros, lighting } = s;
  return { name: typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 60) : 'Imported setup', setup: { keymap, knob, macros, lighting } };
}

const STORE = 'rb40-studio.setups';

export function loadSaved(): SavedSetup[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function storeSaved(list: SavedSetup[]): void {
  localStorage.setItem(STORE, JSON.stringify(list));
}

export const newSaved = (name: string, setup: Setup, original = false): SavedSetup => ({
  id: crypto.randomUUID(),
  name,
  savedAt: new Date().toISOString(),
  ...(original ? { original } : {}),
  setup: structuredClone(setup),
});

export const sameSetup = (a: Setup, b: Setup) => JSON.stringify([a.keymap, a.knob, a.macros, a.lighting]) === JSON.stringify([b.keymap, b.knob, b.macros, b.lighting]);
