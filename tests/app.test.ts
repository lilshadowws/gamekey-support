import { describe, expect, it, vi } from 'vitest';
import { batteryLights, clearLeftover } from '../src/battery';
import { DemoKeyboard, FACTORY_LAYERS } from '../src/hid/demo';
import { isReplyTo } from '../src/hid/transport';
import { describe as label, keyGroups, layerTap, modTap, moveLayerKey } from '../src/protocol/keycodes';
import { Keyboard } from '../src/protocol/keyboard';
import { decodeMacro, decodeMacros, encodeMacro, encodeMacros, fromKeyboard, toKeyboard, type Macro } from '../src/protocol/macros';
import { findPress, SwitchTrust } from '../src/presses';
import { PRESETS, SWITCH_KEY } from '../src/presets';
import { KEYS } from '../src/rb40';
import { applySetup, fromFile, hasSecondLayout, newSaved, readSetup, sameSetup, switchKeys, toFile, withSecondLayout } from '../src/setup';

const connect = async () => {
  const demo = new DemoKeyboard();
  return { demo, kb: await Keyboard.connect(demo) };
};

describe('RB40 layout', () => {
  it('has 42 keys, no overlaps, and every row 12 units wide', () => {
    expect(KEYS).toHaveLength(42);
    expect(new Set(KEYS.map((k) => k.index)).size).toBe(42);
    for (let y = 0; y < 4; y++) {
      const row = KEYS.filter((k) => k.y === y).sort((a, b) => a.x - b.x);
      row.slice(1).forEach((k, i) => expect(k.x).toBeGreaterThanOrEqual(row[i].x + row[i].w));
      const end = row[row.length - 1];
      expect(end.x + end.w).toBe(12);
    }
  });

  it('puts the real keymap in reading order', () => {
    const text = (y: number) => KEYS.filter((k) => k.y === y).map((k) => label(FACTORY_LAYERS[0][k.index], 'us').label).join(' ');
    expect(text(0)).toBe('Esc Q W E R T Y U I O P Bksp');
    expect(text(1)).toBe('Caps A S D F G H J K L Enter');
    expect(text(2)).toBe('Shift Z X C V B N M RShift ↑ ');
    expect(text(3)).toBe('Ctrl Win Alt Space Space ← ↓ →');
  });

  it('shows every key that has a function', () => {
    const shown = new Set(KEYS.map((k) => k.index));
    FACTORY_LAYERS.forEach((l) => l.forEach((c, i) => c && expect(shown.has(i)).toBe(true)));
  });
});

describe('keycodes', () => {
  it('names real and composed keys', () => {
    expect(label(0x412c, 'us')).toMatchObject({ label: 'Space', hold: 'Fn' });
    expect(label(0x5222, 'us').label).toBe('Fn 2');
    expect(label(0x0106, 'us').label).toBe('Ctrl+C');
    expect(label(0x1c, 'de').label).toBe('Z');
    expect(label(modTap(2, 4), 'us')).toMatchObject({ label: 'A', hold: 'Shift' });
    expect(label(layerTap(3, 0x2c), 'us').hold).toBe('Layer 3');
  });

  it('offers no duplicate codes', () => {
    const codes = keyGroups(6, 16).flatMap((g) => g.keys.map((k) => k.code));
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('moves only layer keys', () => {
    const up = (n: number) => n + 3;
    expect(moveLayerKey(0x412c, up)).toBe(0x442c);
    expect(moveLayerKey(0x5222, up)).toBe(0x5225);
    expect(moveLayerKey(0x04, up)).toBe(0x04);
    expect(moveLayerKey(0x7e01, up)).toBe(0x7e01);
  });
});

describe('macros', () => {
  const macro: Macro = [{ type: 'down', code: 0xe0 }, { type: 'tap', code: 6 }, { type: 'up', code: 0xe0 }, { type: 'delay', ms: 250 }, { type: 'text', text: 'hi|1' }];

  it('uses the VIA byte format', () => {
    expect(encodeMacro(macro)).toEqual([1, 2, 0xe0, 1, 1, 6, 1, 3, 0xe0, 1, 4, 50, 53, 48, 124, 104, 105, 124, 49]);
    expect(decodeMacro(encodeMacro(macro))).toEqual(macro);
  });

  it('round-trips a full set and refuses overflow', () => {
    const all: Macro[] = [macro, [], [{ type: 'text', text: 'x' }]];
    expect(decodeMacros([...encodeMacros(all, 100), 0, 0], 3)).toEqual(all);
    expect(() => encodeMacros(all, 5)).toThrow(/room/);
    expect(() => encodeMacro([{ type: 'text', text: 'ü' }])).toThrow();
  });

  it('types the right characters on a German PC', () => {
    const wanted: Macro = [{ type: 'text', text: 'Zy ß@test.de <b> {ü}' }];
    const sent = toKeyboard(wanted, 'de');
    expect(sent[0]).toEqual({ type: 'text', text: 'Yz -' });
    expect(() => encodeMacro(sent)).not.toThrow();
    expect(fromKeyboard(decodeMacro(encodeMacro(sent)), 'de')).toEqual(wanted);
  });
});

describe('keyboard', () => {
  it('ignores late replies to other requests', () => {
    expect(isReplyTo([0x12, 0, 28, 28], new Uint8Array([0x12, 0, 0, 28]))).toBe(false);
    expect(isReplyTo([0x12, 0, 28, 28], new Uint8Array([0x12, 0, 28, 28]))).toBe(true);
    expect(isReplyTo([0x08, 3, 1], new Uint8Array([0xff, 3, 1]))).toBe(true);
  });

  it('refuses firmware it was not built for', async () => {
    const demo = new DemoKeyboard();
    const send = demo.send.bind(demo);
    demo.send = async (b) => {
      const r = await send(b);
      if (b[0] === 0x11) r[1] = 4;
      return r;
    };
    await expect(Keyboard.connect(demo)).rejects.toThrow(/different/);
  });

  it('reads without writing anything', async () => {
    const { demo, kb } = await connect();
    const setup = await readSetup(kb);
    expect(setup.keymap.slice(0, 3)).toEqual(FACTORY_LAYERS);
    expect(setup.lighting).toEqual({ brightness: 0x84, effect: 13, speed: 0x7f, hue: 0x20, sat: 0xbf });
    expect(setup.knob[0]).toEqual({ left: 0xac, right: 0xab });
    expect(demo.log.some((b) => [0x05, 0x07, 0x09, 0x0f, 0x15].includes(b[0]))).toBe(false);
  });

  it('notices when a key is not kept', async () => {
    const { demo, kb } = await connect();
    const send = demo.send.bind(demo);
    demo.send = async (b) => (b[0] === 0x05 ? new Uint8Array(32) : send(b));
    await expect(kb.writeKey(0, 5, 4)).rejects.toThrow(/did not keep/);
  });

  it('never sends the reset or bootloader commands', async () => {
    const { demo, kb } = await connect();
    const s = await readSetup(kb);
    await applySetup(kb, { ...s, keymap: withSecondLayout(s.keymap, 31), macros: s.macros.map(() => [{ type: 'text', text: 'a' }]) });
    expect(demo.log.some((b) => [0x06, 0x0a, 0x0b, 0x10].includes(b[0]))).toBe(false);
  });
});

describe('setups', () => {
  it('restores the original after everything was changed, writing only differences', async () => {
    const { demo, kb } = await connect();
    const original = await readSetup(kb);
    const changed = {
      keymap: withSecondLayout(original.keymap, 31),
      knob: original.knob.map(() => ({ left: 0xaa, right: 0xa9 })),
      macros: original.macros.map((_, i): Macro => (i === 2 ? [{ type: 'text', text: 'hello '.repeat(12) }] : [])),
      lighting: { brightness: 200, effect: 1, speed: 10, hue: 0, sat: 255 },
    };
    expect(sameSetup(await applySetup(kb, changed), changed)).toBe(true);
    expect(demo.savedLight[4]).toEqual([0, 255]);
    expect(sameSetup(await applySetup(kb, original), original)).toBe(true);
    demo.log.length = 0;
    await applySetup(kb, original);
    expect(demo.log.some((b) => [0x05, 0x07, 0x0f, 0x15].includes(b[0]))).toBe(false);
  });

  it('builds a self-contained second layout', () => {
    const base = [...FACTORY_LAYERS, ...FACTORY_LAYERS.map((l) => l.map(() => 0))];
    expect(hasSecondLayout(base)).toBe(false);
    const two = withSecondLayout(base, 31);
    expect(two[3][38]).toBe(0x442c); // right Space holds Fn of layout 2
    expect(two[4][37]).toBe(0x5225);
    expect(switchKeys(two)).toEqual({ toSecond: [1, 31], toFirst: [4, 31] });
    expect(two[0]).toEqual(base[0]);
  });

  it('exports, imports and rejects bad files', async () => {
    const { kb } = await connect();
    const setup = await readSetup(kb);
    const text = toFile(newSaved('Work', setup));
    expect(fromFile(text, 16, 2220)).toEqual({ name: 'Work', setup });
    expect(() => fromFile('nope', 16, 2220)).toThrow();
    expect(() => fromFile(text.replace('"hue": 32', '"hue": 999'), 16, 2220)).toThrow(/damaged/);
    const short = JSON.parse(text);
    short.setup.keymap[0].pop();
    expect(() => fromFile(JSON.stringify(short), 16, 2220)).toThrow(/damaged/);
  });
});

describe('key tester', () => {
  it('finds the pressed key, Fn layers included', () => {
    expect(findPress(FACTORY_LAYERS, 0x05)).toEqual({ layer: 0, indexes: [29] });
    expect(findPress(FACTORY_LAYERS, 0x1e)).toEqual({ layer: 1, indexes: [1] });
    expect(findPress(FACTORY_LAYERS, 0x35)).toEqual({ layer: 1, indexes: [0] });
    expect(findPress(FACTORY_LAYERS, 0x2c)).toEqual({ layer: 0, indexes: [37, 38] });
    expect(findPress(FACTORY_LAYERS, 0x68)).toBeNull();
  });

  it('gives up on a switch report that never matches', () => {
    const t = new SwitchTrust();
    for (let press = 0; press < 4; press++) {
      t.pcSaw([5]);
      for (let i = 0; i < 5; i++) t.report(new Set());
    }
    expect(t.trusted).toBe(false);
    expect(t.rejected).toBe(true);
  });

  it('trusts one that does, but not a stuck one', () => {
    const t = new SwitchTrust();
    t.pcSaw([5]);
    t.report(new Set(KEYS.map((k) => k.index)));
    expect(t.trusted).toBe(false);
    t.report(new Set([5]));
    expect(t.trusted).toBe(true);
  });
});

describe('battery', () => {
  it('reads the level, and rejects nonsense', async () => {
    const { demo, kb } = await connect();
    expect(await kb.readBattery()).toEqual({ percent: 75, wired: true });
    demo.connection = 1;
    expect(await kb.readBattery()).toEqual({ percent: 75, wired: false });
    demo.battery = 0;
    expect(await kb.readBattery()).toBeNull();
    demo.battery = 200;
    expect(await kb.readBattery()).toBeNull();
  });

  it('never stores or reports the battery colour as the lighting', async () => {
    const { demo, kb } = await connect();
    const own = await kb.readLighting();
    const stored = structuredClone(demo.savedLight);
    await kb.showTemporary(batteryLights(100));
    expect(demo.light[4]).toEqual([85, 255]);
    expect((await readSetup(kb)).lighting).toEqual(own);
    await kb.saveLighting();
    expect(demo.savedLight).toEqual(stored);
    await kb.showTemporary(null);
    expect(demo.light).toEqual(stored);

    // Loading a setup while it shows stores the setup's lights.
    await kb.showTemporary(batteryLights(50));
    const target = await readSetup(kb);
    await applySetup(kb, { ...target, lighting: { ...own, effect: 1, hue: 165, sat: 255 } }, () => undefined);
    expect(demo.savedLight[4]).toEqual([165, 255]);
  });

  it('puts the lights back after the page was closed, unless they changed since', async () => {
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, removeItem: (k: string) => box.delete(k) });
    const { demo, kb } = await connect();
    const before = structuredClone(demo.light);
    const lights = await kb.showTemporary(batteryLights(50));
    box.set('rb40-studio.battery-lights', JSON.stringify(lights));
    await clearLeftover(await Keyboard.connect(demo));
    expect(demo.light).toEqual(before);
    expect(box.size).toBe(0);

    box.set('rb40-studio.battery-lights', JSON.stringify(lights));
    demo.light[4] = [1, 2];
    await clearLeftover(await Keyboard.connect(demo));
    expect(demo.light[4]).toEqual([1, 2]);
    vi.unstubAllGlobals();
  });
});

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s is a valid setup and lands on the keyboard unchanged', async (_, preset) => {
    const { kb } = await connect();
    expect(fromFile(toFile(preset), kb.macroCount, kb.macroSize).setup).toEqual(preset.setup);
    expect(sameSetup(await applySetup(kb, preset.setup), preset.setup)).toBe(true);
  });

  it('joins Gaming to Standard as layout 2 without losing a key', () => {
    const [both, standard, gaming] = PRESETS.map((p) => p.setup);
    expect([both, standard, gaming].map((s) => s.keymap.length)).toEqual([6, 6, 6]);
    expect(KEYS.some((k) => k.index === SWITCH_KEY)).toBe(true);
    // It is AltGr in both layouts, stays that, and was empty with Fn held. Right Space is Fn in both.
    for (const s of [standard, gaming]) expect([s.keymap[0][SWITCH_KEY], s.keymap[1][SWITCH_KEY]]).toEqual([0xe6, 0]);
    expect([both.keymap[0], both.keymap[3]].map((l) => [l[SWITCH_KEY], l[38]])).toEqual([[0xe6, 0x412c], [0xe6, 0x442c]]);
    expect(switchKeys(both.keymap)).toEqual({ toSecond: [1, SWITCH_KEY], toFirst: [4, SWITCH_KEY] });
    const differs = (a: number[], b: number[]) => a.flatMap((c, i) => (c === b[i] ? [] : [i]));
    expect([0, 1, 2].map((l) => differs(both.keymap[l], standard.keymap[l]))).toEqual([[], [SWITCH_KEY], []]);
    // Gaming is the same but for the switch and its Fn keys, which now open its own Fn layers.
    const changed = [0, 1, 2].flatMap((l) => differs(both.keymap[l + 3], gaming.keymap[l]).map((i) => [gaming.keymap[l][i], both.keymap[l + 3][i]]));
    expect(changed).toEqual([[0x5221, 0x5224], [0x412c, 0x442c], [0x5221, 0x5224], [0, 0x5200], [0x5222, 0x5225]]);
    expect(both.knob).toEqual([...standard.knob.slice(0, 3), ...gaming.knob.slice(0, 3)]);
  });

  it('are told apart by the tester', () => {
    const { keymap } = PRESETS[0].setup;
    expect(findPress(keymap, 0x14)).toEqual({ layer: 0, indexes: [1] });
    expect(findPress(keymap, 0x14, 3)).toEqual({ layer: 3, indexes: [12] });
  });
});
