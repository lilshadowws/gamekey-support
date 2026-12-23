/** What the app knows about the Raven Boy RB40, read from a real one over USB. */
export const RB40 = {
  vendorId: 0x28e9,
  productId: 0xcb6f,
  rows: 4,
  cols: 11,
  layers: 6,
  /** VIA channel 3 is the RGB matrix. */
  lightChannel: 3,
  /**
   * The maker's own channel. Value 5 read 75 while Windows showed 76% battery,
   * and value 1 read 0 on the cable and 1 on Bluetooth.
   */
  boardChannel: 0,
  connectionValue: 1,
  batteryValue: 5,
} as const;

export const KEY_COUNT = RB40.rows * RB40.cols;

export interface PhysicalKey {
  /** Position in the keyboard's memory: row * 11 + column. */
  index: number;
  x: number;
  y: number;
  w: number;
}

const at = (row: number, col: number) => row * RB40.cols + col;

function row(y: number, startX: number, keys: [index: number, width: number][]): PhysicalKey[] {
  let x = startX;
  return keys.map(([index, w]) => {
    const key = { index, x, y, w };
    x += w;
    return key;
  });
}

// The board is wired as 4 x 11, so Backspace (12th key of the top row) sits in
// the bottom row electrically, and B and M are swapped.
export const KEYS: PhysicalKey[] = [
  ...row(0, 0, [...Array.from({ length: 11 }, (_, c): [number, number] => [at(0, c), 1]), [at(3, 7), 1]]),
  ...row(1, 0, Array.from({ length: 11 }, (_, c): [number, number] => [at(1, c), c === 0 ? 1.25 : c === 10 ? 1.75 : 1])),
  ...row(2, 0, [
    [at(2, 0), 1.75], [at(2, 1), 1], [at(2, 2), 1], [at(2, 3), 1], [at(2, 4), 1], [at(2, 7), 1], [at(2, 6), 1], [at(2, 5), 1],
    [at(2, 8), 1.25], [at(2, 9), 1], [at(2, 10), 1],
  ]),
  ...row(3, 0, [[at(3, 0), 1.25], [at(3, 1), 1], [at(3, 2), 1.25], [at(3, 4), 2.75], [at(3, 5), 2.25]]),
  ...row(3, 9, [[at(3, 8), 1], [at(3, 9), 1], [at(3, 10), 1]]),
];

/**
 * Effect names from other keyboards with the same chip maker and firmware
 * family. The RB40's own list isn't published, so they may be off by a few.
 */
export const EFFECTS = [
  'Off', 'Solid colour', 'Gradient up/down', 'Gradient left/right', 'Breathing', 'Band (saturation)', 'Band (brightness)',
  'Pinwheel (saturation)', 'Pinwheel (brightness)', 'Spiral (saturation)', 'Spiral (brightness)', 'Rainbow cycle',
  'Rainbow left/right', 'Rainbow up/down', 'Rainbow out/in', 'Rainbow out/in dual', 'Rainbow chevron', 'Rainbow pinwheel',
  'Rainbow spiral', 'Dual beacon', 'Rainbow beacon', 'Rainbow pinwheels', 'Hue breathing', 'Hue pendulum', 'Hue wave',
  'Typing heatmap', 'Digital rain', 'Reactive simple', 'Reactive', 'Reactive wide', 'Reactive multi wide', 'Reactive cross',
  'Reactive multi cross', 'Reactive nexus', 'Reactive multi nexus', 'Splash', 'Multi splash', 'Solid splash', 'Solid multi splash',
];
export const SOLID = 1;
