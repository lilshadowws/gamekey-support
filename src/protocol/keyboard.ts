import type { Transport } from '../hid/transport';
import { RB40 } from '../rb40';
import { decodeMacros, encodeMacros, type Macro } from './macros';

const CMD = {
  protocolVersion: 0x01,
  getValue: 0x02,
  getKeycode: 0x04,
  setKeycode: 0x05,
  lightSet: 0x07,
  lightGet: 0x08,
  lightSave: 0x09,
  macroCount: 0x0c,
  macroSize: 0x0d,
  macroRead: 0x0e,
  macroWrite: 0x0f,
  layerCount: 0x11,
  keymapRead: 0x12,
  encoderGet: 0x14,
  encoderSet: 0x15,
  unhandled: 0xff,
} as const;

const LIGHT = { brightness: 1, effect: 2, speed: 3, colour: 4 } as const;
const SWITCH_STATE = 0x03;
const CHUNK = 28;

const hi = (n: number) => (n >> 8) & 0xff;
const lo = (n: number) => n & 0xff;

export interface Lighting {
  brightness: number;
  effect: number;
  speed: number;
  hue: number;
  sat: number;
}

export interface Battery {
  percent: number;
  /** In wired mode, which also means charging or full. */
  wired: boolean;
}

export const sameLighting = (a: Lighting, b: Lighting) =>
  a.brightness === b.brightness && a.effect === b.effect && a.speed === b.speed && a.hue === b.hue && a.sat === b.sat;

export interface Knob {
  left: number;
  right: number;
}

/** The VIA commands the RB40 understands, as typed calls. Holds no UI state. */
export class Keyboard {
  private constructor(
    readonly transport: Transport,
    readonly macroCount: number,
    readonly macroSize: number,
  ) {}

  static async connect(transport: Transport): Promise<Keyboard> {
    const version = await transport.send([CMD.protocolVersion]);
    const protocol = (version[1] << 8) | version[2];
    const layers = (await transport.send([CMD.layerCount]))[1];
    if (version[0] !== CMD.protocolVersion || protocol < 12 || layers !== RB40.layers) {
      throw new Error(
        `This keyboard's firmware is different from the one this app was built for (protocol ${protocol}, ${layers} layers). Nothing was changed.`,
      );
    }
    const count = await transport.send([CMD.macroCount]);
    const size = await transport.send([CMD.macroSize]);
    return new Keyboard(transport, count[1], (size[1] << 8) | size[2]);
  }

  // Keymap ------------------------------------------------------------------

  /** Writes one key and checks the keyboard kept it. The firmware saves keymap changes by itself. */
  async writeKey(layer: number, index: number, code: number): Promise<void> {
    const place = [layer, Math.floor(index / RB40.cols), index % RB40.cols];
    await this.transport.send([CMD.setKeycode, ...place, hi(code), lo(code)]);
    const r = await this.transport.send([CMD.getKeycode, ...place]);
    if (((r[4] << 8) | r[5]) !== code) throw new Error('The keyboard did not keep that key.');
  }

  private async readChunks(cmd: number, length: number): Promise<number[]> {
    const out: number[] = [];
    for (let at = 0; at < length; at += CHUNK) {
      const n = Math.min(CHUNK, length - at);
      const r = await this.transport.send([cmd, hi(at), lo(at), n]);
      if (r[0] === CMD.unhandled) throw new Error('The keyboard refused to send its settings.');
      out.push(...r.slice(4, 4 + n));
    }
    return out;
  }

  async readKeymap(): Promise<number[][]> {
    const perLayer = RB40.rows * RB40.cols;
    const bytes = await this.readChunks(CMD.keymapRead, RB40.layers * perLayer * 2);
    return Array.from({ length: RB40.layers }, (_, l) =>
      Array.from({ length: perLayer }, (_, i) => {
        const at = (l * perLayer + i) * 2;
        return (bytes[at] << 8) | bytes[at + 1];
      }),
    );
  }

  /** Key positions whose switches are down right now, or null when the keyboard can't say. */
  async readSwitches(): Promise<Set<number> | null> {
    const r = await this.transport.send([CMD.getValue, SWITCH_STATE, 0]);
    if (r[0] === CMD.unhandled) return null;
    const down = new Set<number>();
    for (let row = 0; row < RB40.rows; row++) {
      // Two bytes per row, high byte first.
      const bits = (r[3 + row * 2] << 8) | r[4 + row * 2];
      for (let col = 0; col < RB40.cols; col++) if (bits & (1 << col)) down.add(row * RB40.cols + col);
    }
    return down;
  }

  /** Battery level, or null when the keyboard doesn't give a believable one. */
  async readBattery(): Promise<Battery | null> {
    const read = async (id: number) => {
      const r = await this.transport.send([CMD.lightGet, RB40.boardChannel, id]);
      return r[0] === CMD.unhandled ? null : r[3];
    };
    const percent = await read(RB40.batteryValue);
    if (percent === null || percent < 1 || percent > 100) return null;
    return { percent, wired: (await read(RB40.connectionValue)) === 0 };
  }

  // Knob --------------------------------------------------------------------

  async readKnob(layer: number): Promise<Knob> {
    const read = async (clockwise: number) => {
      const r = await this.transport.send([CMD.encoderGet, layer, 0, clockwise]);
      return r[0] === CMD.unhandled ? 0 : (r[4] << 8) | r[5];
    };
    return { left: await read(0), right: await read(1) };
  }

  async writeKnob(layer: number, side: keyof Knob, code: number): Promise<void> {
    await this.transport.send([CMD.encoderSet, layer, 0, side === 'right' ? 1 : 0, hi(code), lo(code)]);
    if ((await this.readKnob(layer))[side] !== code) throw new Error('The keyboard did not keep that knob setting.');
  }

  // Macros ------------------------------------------------------------------

  private readMacroBytes = () => this.readChunks(CMD.macroRead, this.macroSize);

  async readMacros(): Promise<Macro[]> {
    return decodeMacros(await this.readMacroBytes(), this.macroCount);
  }

  async writeMacros(macros: Macro[]): Promise<void> {
    const wanted = encodeMacros(macros, this.macroSize);
    while (wanted.length < this.macroSize) wanted.push(0);
    const current = await this.readMacroBytes();
    for (let at = 0; at < this.macroSize; at += CHUNK) {
      const part = wanted.slice(at, at + CHUNK);
      if (part.every((b, i) => b === current[at + i])) continue;
      await this.transport.send([CMD.macroWrite, hi(at), lo(at), part.length, ...part]);
    }
    const stored = await this.readMacroBytes();
    if (stored.some((b, i) => b !== wanted[i])) throw new Error('The keyboard did not keep the macros correctly. Please try again.');
  }

  // Lighting ----------------------------------------------------------------

  private async readLight(id: number): Promise<Uint8Array> {
    const r = await this.transport.send([CMD.lightGet, RB40.lightChannel, id]);
    if (r[0] === CMD.unhandled) throw new Error('The keyboard did not report its lighting.');
    return r.slice(3);
  }

  /** The person's own lighting while temporary lights are showing. */
  private own: Lighting | null = null;
  private lightLock: Promise<unknown> = Promise.resolve();

  /** Lighting takes several commands, so whole changes wait for each other. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const result = this.lightLock.then(job);
    this.lightLock = result.catch(() => undefined);
    return result;
  }

  /** The person's own lighting, even while temporary lights are showing. */
  readLighting(): Promise<Lighting> {
    return this.exclusive(async () => this.own ?? this.readShown());
  }

  /** Shows lights without making them the person's setting. Null goes back to their own. */
  showTemporary(make: ((own: Lighting) => Lighting) | null): Promise<{ own: Lighting; shown: Lighting } | null> {
    return this.exclusive(async () => {
      if (!make) {
        if (this.own) await this.writeShown(this.own);
        this.own = null;
        return null;
      }
      const own = (this.own ??= await this.readShown());
      const shown = make(own);
      await this.writeShown(shown);
      return { own, shown };
    });
  }

  private async readShown(): Promise<Lighting> {
    const brightness = (await this.readLight(LIGHT.brightness))[0];
    const effect = (await this.readLight(LIGHT.effect))[0];
    const speed = (await this.readLight(LIGHT.speed))[0];
    const [hue, sat] = await this.readLight(LIGHT.colour);
    return { brightness, effect, speed, hue, sat };
  }

  /** Changes the lights straight away. They go back after unplugging unless saveLighting is called. */
  writeLighting(next: Lighting): Promise<void> {
    return this.exclusive(async () => {
      await this.writeShown(next);
      this.own = null;
    });
  }

  private async writeShown(next: Lighting): Promise<void> {
    const set = async (id: number, ...value: number[]) => {
      const r = await this.transport.send([CMD.lightSet, RB40.lightChannel, id, ...value]);
      if (r[0] === CMD.unhandled) throw new Error('The keyboard did not accept that lighting setting.');
    };
    await set(LIGHT.effect, next.effect);
    await set(LIGHT.speed, next.speed);
    await set(LIGHT.colour, next.hue, next.sat);
    await set(LIGHT.brightness, next.brightness);
  }

  /** Stores the lights in the keyboard. Temporary lights are never stored. */
  saveLighting(): Promise<void> {
    return this.exclusive(async () => {
      if (!this.own) await this.transport.send([CMD.lightSave, RB40.lightChannel]);
    });
  }
}
