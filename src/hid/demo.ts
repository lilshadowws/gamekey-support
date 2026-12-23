import { KEY_COUNT, RB40 } from '../rb40';
import type { Transport } from './transport';

/** The first three layers as read from a real RB40; the other three were empty. */
export const FACTORY_LAYERS: number[][] = [
  [
    0x29, 0x14, 0x1a, 0x08, 0x15, 0x17, 0x1c, 0x18, 0x0c, 0x12, 0x13,
    0x39, 0x04, 0x16, 0x07, 0x09, 0x0a, 0x0b, 0x0d, 0x0e, 0x0f, 0x28,
    0xe1, 0x1d, 0x1b, 0x06, 0x19, 0x10, 0x11, 0x05, 0xe5, 0x52, 0,
    0xe0, 0xe3, 0xe2, 0, 0x2c, 0x412c, 0, 0x2a, 0x50, 0x51, 0x4f,
  ],
  [
    0x0235, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27,
    0x2b, 0x7821, 0x7822, 0x7823, 0x7824, 0x7825, 0x7826, 0x7827, 0x7828, 0x7829, 0x782a,
    0xe1, 0x7e01, 0x7e04, 0x7e05, 0x7e02, 0x7820, 0x7e08, 0x7e00, 0xe5, 0, 0,
    0, 0, 0, 0, 0x5222, 0, 0, 0x4c, 0, 0, 0,
  ],
  Array.from({ length: KEY_COUNT }, (_, i) => (i === 27 ? 0x7e0a : i === 28 ? 0x7e0b : 0)),
];

/** A stand-in RB40 that answers the same commands, for the demo and the tests. */
export class DemoKeyboard implements Transport {
  readonly name = 'RB40 (demo)';
  readonly vendorId = RB40.vendorId;
  readonly productId = RB40.productId;
  readonly isDemo = true;
  /** Commands received, for tests. */
  readonly log: number[][] = [];
  keymap = new Uint8Array(RB40.layers * KEY_COUNT * 2);
  macros = new Uint8Array(2220);
  knob = Array.from({ length: RB40.layers }, (_, l) => (l === 0 ? [0xac, 0xab] : l === 1 ? [0x7826, 0x7825] : [0, 0]));
  light: Record<number, number[]> = { 1: [0x84], 2: [0x0d], 3: [0x7f], 4: [0x20, 0xbf] };
  battery = 75;
  /** 0 is the cable, 1 is Bluetooth. */
  connection = 0;
  savedLight = structuredClone(this.light);

  constructor() {
    FACTORY_LAYERS.forEach((layer, l) =>
      layer.forEach((code, i) => this.keymap.set([code >> 8, code & 0xff], (l * KEY_COUNT + i) * 2)),
    );
  }

  async send(bytes: number[]): Promise<Uint8Array> {
    this.log.push(bytes);
    const p = new Uint8Array(32);
    p.set(bytes);
    const offset = (p[1] << 8) | p[2];
    const at = ((p[1] * RB40.rows + p[2]) * RB40.cols + p[3]) * 2;
    const copyOut = (source: Uint8Array) => p.set(source.slice(offset, offset + p[3]), 4);
    switch (p[0]) {
      case 0x01: p.set([0, 12], 1); break;
      case 0x11: p[1] = RB40.layers; break;
      case 0x0c: p[1] = 16; break;
      case 0x0d: p.set([this.macros.length >> 8, this.macros.length & 0xff], 1); break;
      case 0x04: p.set(this.keymap.slice(at, at + 2), 4); break;
      case 0x05: this.keymap.set(p.slice(4, 6), at); break;
      case 0x12: copyOut(this.keymap); break;
      case 0x0e: copyOut(this.macros); break;
      case 0x0f: this.macros.set(p.slice(4, 4 + p[3]), offset); break;
      case 0x14: p.set([this.knob[p[1]][p[3]] >> 8, this.knob[p[1]][p[3]] & 0xff], 4); break;
      case 0x15: this.knob[p[1]][p[3]] = (p[4] << 8) | p[5]; break;
      case 0x07:
        if (p[1] === RB40.lightChannel && this.light[p[2]]) this.light[p[2]] = [...p.slice(3, 3 + this.light[p[2]].length)];
        else p[0] = 0xff;
        break;
      case 0x08:
        if (p[1] === RB40.lightChannel && this.light[p[2]]) p.set(this.light[p[2]], 3);
        else if (p[1] === RB40.boardChannel) p[3] = p[2] === RB40.batteryValue ? this.battery : p[2] === RB40.connectionValue ? this.connection : 0;
        else p[0] = 0xff;
        break;
      case 0x09: this.savedLight = structuredClone(this.light); break;
      default: p[0] = 0xff;
    }
    return p;
  }

  async close() {}
  onDisconnect() {}
}
