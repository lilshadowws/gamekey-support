import type { Transport } from '../hid/transport';
import { schemeFor, type Scheme } from './keycodes';
import { decodeMacros, encodeMacros, macroFormat, type Macro, type MacroFormat } from './macros';

const CMD = {
  protocolVersion: 0x01,
  getValue: 0x02,
  setValue: 0x03,
  getKeycode: 0x04,
  setKeycode: 0x05,
  lightSet: 0x07,
  lightGet: 0x08,
  lightSave: 0x09,
  macroCount: 0x0c,
  macroSize: 0x0d,
  macroRead: 0x0e,
  macroWrite: 0x0f,
  macroReset: 0x10,
  layerCount: 0x11,
  keymapRead: 0x12,
  encoderGet: 0x14,
  encoderSet: 0x15,
  vial: 0xfe,
  unhandled: 0xff,
} as const;

const VALUE = { layoutOptions: 0x02, matrixState: 0x03 } as const;
const CHUNK = 28;

const hi = (n: number) => (n >> 8) & 0xff;
const lo = (n: number) => n & 0xff;

export class NotAViaKeyboardError extends Error {
  constructor() {
    super('This device has the right USB channel, but it did not answer like a VIA or Vial keyboard.');
    this.name = 'NotAViaKeyboardError';
  }
}

/** The VIA and Vial commands, as typed calls. Holds no UI state. */
export class Keyboard {
  private constructor(
    readonly transport: Transport,
    readonly viaProtocol: number,
    /** -1 when the keyboard isn't a Vial one. */
    readonly vialProtocol: number,
    readonly layerCount: number,
    readonly macroCount: number,
    readonly macroSize: number,
  ) {}

  static async connect(transport: Transport): Promise<Keyboard> {
    const version = await transport.send([CMD.protocolVersion]);
    const via = (version[1] << 8) | version[2];
    if (version[0] !== CMD.protocolVersion || via === 0 || via > 0xff) throw new NotAViaKeyboardError();
    // A plain VIA board answers "unhandled" or echoes; a Vial board answers with a small version number.
    const id = await transport.send([CMD.vial, 0x00]);
    const vialVersion = id[0] | (id[1] << 8) | (id[2] << 16) | (id[3] << 24);
    const isVial = vialVersion >= 0 && vialVersion < 0x20 && id.slice(4, 12).some((b) => b !== 0);
    const layers = await transport.send([CMD.layerCount]);
    const count = await transport.send([CMD.macroCount]);
    const size = await transport.send([CMD.macroSize]);
    const ok = (r: Uint8Array) => r[0] !== CMD.unhandled;
    return new Keyboard(
      transport,
      via,
      isVial ? vialVersion : -1,
      ok(layers) && layers[1] > 0 && layers[1] <= 32 ? layers[1] : 4,
      ok(count) ? count[1] : 0,
      ok(size) ? (size[1] << 8) | size[2] : 0,
    );
  }

  get isVial() {
    return this.vialProtocol >= 0;
  }

  get scheme(): Scheme {
    return schemeFor(this.viaProtocol, this.vialProtocol);
  }

  get macros(): MacroFormat {
    return macroFormat(this.viaProtocol, this.vialProtocol);
  }

  /** Lighting commands carry a channel byte only on VIA protocol 11 and later. */
  get hasLightChannels() {
    return this.viaProtocol >= 11;
  }

  // Keymap ------------------------------------------------------------------

  async readKeycode(layer: number, row: number, col: number): Promise<number> {
    const r = await this.transport.send([CMD.getKeycode, layer, row, col]);
    return (r[4] << 8) | r[5];
  }

  /** Writes one key and confirms the keyboard stored it. The firmware saves keymap changes by itself. */
  async writeKeycode(layer: number, row: number, col: number, code: number): Promise<void> {
    await this.transport.send([CMD.setKeycode, layer, row, col, hi(code), lo(code)]);
    const stored = await this.readKeycode(layer, row, col);
    if (stored !== code) throw new Error('The keyboard did not keep that key. It may be locked or not support this function.');
  }

  async readBuffer(byteOffset: number, byteLength: number): Promise<number[]> {
    return this.readChunks(CMD.keymapRead, byteOffset, byteLength);
  }

  private async readChunks(cmd: number, start: number, length: number): Promise<number[]> {
    const out: number[] = [];
    for (let at = 0; at < length; at += CHUNK) {
      const n = Math.min(CHUNK, length - at);
      const r = await this.transport.send([cmd, hi(start + at), lo(start + at), n]);
      if (r[0] === CMD.unhandled) throw new Error('This keyboard does not support reading its memory in blocks.');
      out.push(...r.slice(4, 4 + n));
    }
    return out;
  }

  async readKeymap(rows: number, cols: number): Promise<number[][]> {
    const bytes = await this.readBuffer(0, this.layerCount * rows * cols * 2);
    return Array.from({ length: this.layerCount }, (_, l) =>
      Array.from({ length: rows * cols }, (_, i) => {
        const at = (l * rows * cols + i) * 2;
        return (bytes[at] << 8) | bytes[at + 1];
      }),
    );
  }

  // Knob --------------------------------------------------------------------

  async readEncoder(layer: number, id: number): Promise<{ ccw: number; cw: number } | null> {
    if (this.isVial) {
      const r = await this.transport.send([CMD.vial, 0x03, layer, id]);
      if (r[0] === CMD.vial) return null;
      return { ccw: (r[0] << 8) | r[1], cw: (r[2] << 8) | r[3] };
    }
    if (this.viaProtocol < 10) return null;
    const ccw = await this.transport.send([CMD.encoderGet, layer, id, 0]);
    if (ccw[0] === CMD.unhandled) return null;
    const cw = await this.transport.send([CMD.encoderGet, layer, id, 1]);
    return { ccw: (ccw[4] << 8) | ccw[5], cw: (cw[4] << 8) | cw[5] };
  }

  async writeEncoder(layer: number, id: number, clockwise: boolean, code: number): Promise<void> {
    if (this.isVial) await this.transport.send([CMD.vial, 0x04, layer, id, +clockwise, hi(code), lo(code)]);
    else await this.transport.send([CMD.encoderSet, layer, id, +clockwise, hi(code), lo(code)]);
    const stored = await this.readEncoder(layer, id);
    if ((clockwise ? stored?.cw : stored?.ccw) !== code) throw new Error('The keyboard did not keep that knob setting.');
  }

  // Macros ------------------------------------------------------------------

  async readMacros(): Promise<Macro[]> {
    if (!this.macroCount || !this.macroSize) return [];
    return decodeMacros(await this.readChunks(CMD.macroRead, 0, this.macroSize), this.macroCount, this.macros);
  }

  async writeMacros(macros: Macro[]): Promise<void> {
    const bytes = encodeMacros(macros, this.macros, this.macroSize);
    // Checked before erasing: a locked Vial board would accept the reset and then refuse the new macros.
    if (await this.isLocked()) throw new Error('Unlock the keyboard before changing macros.');
    const last = this.macroSize - 1;
    const write = (at: number, data: number[]) => this.transport.send([CMD.macroWrite, hi(at), lo(at), data.length, ...data]);
    await this.transport.send([CMD.macroReset]);
    // A non-zero last byte tells the firmware not to run half-written macros.
    await write(last, [0xff]);
    try {
      for (let at = 0; at < bytes.length; at += CHUNK) await write(at, bytes.slice(at, at + CHUNK));
    } finally {
      await write(last, [0]);
    }
    const stored = await this.readChunks(CMD.macroRead, 0, bytes.length);
    if (stored.some((b, i) => b !== bytes[i])) throw new Error('The keyboard did not keep the macros correctly. Please try again.');
  }

  // Lighting and other maker-defined values -----------------------------------

  async readValue(address: number[], length = 4): Promise<number[] | null> {
    const r = await this.transport.send([CMD.lightGet, ...address]);
    if (r[0] === CMD.unhandled) return null;
    return [...r.slice(1 + address.length, 1 + address.length + length)];
  }

  async writeValue(address: number[], value: number[]): Promise<void> {
    const r = await this.transport.send([CMD.lightSet, ...address, ...value]);
    if (r[0] === CMD.unhandled) throw new Error('The keyboard does not support this setting.');
  }

  /** Lighting is lost on unplugging unless it is saved. */
  async saveValues(channel: number): Promise<void> {
    await this.transport.send(this.hasLightChannels ? [CMD.lightSave, channel] : [CMD.lightSave]);
  }

  // Layout options, matrix ----------------------------------------------------

  async readLayoutOptions(): Promise<number> {
    const r = await this.transport.send([CMD.getValue, VALUE.layoutOptions]);
    if (r[0] === CMD.unhandled) return 0;
    return ((r[2] << 24) | (r[3] << 16) | (r[4] << 8) | r[5]) >>> 0;
  }

  async writeLayoutOptions(value: number): Promise<void> {
    await this.transport.send([CMD.setValue, VALUE.layoutOptions, value >>> 24, (value >> 16) & 0xff, hi(value), lo(value)]);
  }

  /** The switches that are down right now, as "row,col". */
  async readPressed(rows: number, cols: number): Promise<Set<string>> {
    const perRow = Math.ceil(cols / 8);
    const paged = this.viaProtocol >= 12;
    const rowsPerReply = Math.floor(CHUNK / perRow);
    const down = new Set<string>();
    for (let first = 0; first < rows; first += rowsPerReply) {
      const r = await this.transport.send([CMD.getValue, VALUE.matrixState, ...(paged ? [first] : [])]);
      if (r[0] === CMD.unhandled) return down;
      const data = r.slice(paged ? 3 : 2);
      for (let row = first; row < Math.min(rows, first + rowsPerReply); row++) {
        for (let col = 0; col < cols; col++) {
          const byte = data[(row - first) * perRow + (perRow - 1 - (col >> 3))];
          if (byte & (1 << (col & 7))) down.add(`${row},${col}`);
        }
      }
      if (!paged) break;
    }
    return down;
  }

  // Vial ----------------------------------------------------------------------

  /** The compressed description a Vial keyboard carries about itself. */
  async readVialDefinition(): Promise<Uint8Array> {
    const s = await this.transport.send([CMD.vial, 0x01]);
    const size = (s[0] | (s[1] << 8) | (s[2] << 16) | (s[3] << 24)) >>> 0;
    if (size === 0 || size > 0x20000) throw new Error('The keyboard reported an impossible layout size.');
    const out = new Uint8Array(size);
    for (let page = 0; page * 32 < size; page++) {
      const r = await this.transport.send([CMD.vial, 0x02, lo(page), hi(page)]);
      out.set(r.slice(0, Math.min(32, size - page * 32)), page * 32);
    }
    return out;
  }

  async unlockStatus(): Promise<{ unlocked: boolean; keys: [number, number][] }> {
    if (!this.isVial) return { unlocked: true, keys: [] };
    const r = await this.transport.send([CMD.vial, 0x05]);
    const keys: [number, number][] = [];
    for (let i = 2; i + 1 < 32; i += 2) if (r[i] !== 0xff && r[i + 1] !== 0xff) keys.push([r[i], r[i + 1]]);
    return { unlocked: r[0] === 1, keys };
  }

  async isLocked(): Promise<boolean> {
    return this.isVial && !(await this.unlockStatus()).unlocked;
  }

  async startUnlock(): Promise<void> {
    await this.transport.send([CMD.vial, 0x06]);
  }

  /** Call every 200 ms or so while the unlock keys are held. */
  async pollUnlock(): Promise<{ unlocked: boolean; remaining: number }> {
    const r = await this.transport.send([CMD.vial, 0x07]);
    return { unlocked: r[0] === 1, remaining: r[2] };
  }
}
