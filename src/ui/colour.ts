/** Hue and saturation use the keyboard's 0-255 scale; brightness is handled separately. */
export function toHex(hue: number, sat: number): string {
  const h = (hue / 256) * 6;
  const s = sat / 255;
  const channel = (n: number) => {
    const k = (n + h) % 6;
    return Math.round((1 - s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

export function fromHex(hex: string): { hue: number; sat: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return { hue: 0, sat: 0 };
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: Math.round((h / 6) * 256) % 256, sat: Math.round((d / max) * 255) };
}
