/** Browser key names to USB key codes, for picking a key by pressing it. */
const NAMED: Record<string, number> = {
  Enter: 0x28, Escape: 0x29, Backspace: 0x2a, Tab: 0x2b, Space: 0x2c, Minus: 0x2d, Equal: 0x2e, BracketLeft: 0x2f,
  BracketRight: 0x30, Backslash: 0x31, Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38,
  CapsLock: 0x39, Insert: 0x49, Home: 0x4a, PageUp: 0x4b, Delete: 0x4c, End: 0x4d, PageDown: 0x4e, ArrowRight: 0x4f,
  ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52, IntlBackslash: 0x64, ControlLeft: 0xe0, ShiftLeft: 0xe1, AltLeft: 0xe2,
  MetaLeft: 0xe3, ControlRight: 0xe4, ShiftRight: 0xe5, AltRight: 0xe6, MetaRight: 0xe7,
  AudioVolumeMute: 0xa8, AudioVolumeUp: 0xa9, AudioVolumeDown: 0xaa, MediaTrackNext: 0xab, MediaTrackPrevious: 0xac,
  MediaStop: 0xad, MediaPlayPause: 0xae, PrintScreen: 0x46, ScrollLock: 0x47, Pause: 0x48, ContextMenu: 0x65,
};

export function usbCode(browserCode: string): number | undefined {
  if (/^Key[A-Z]$/.test(browserCode)) return browserCode.charCodeAt(3) - 65 + 4;
  if (/^Digit\d$/.test(browserCode)) return browserCode === 'Digit0' ? 0x27 : 0x1e + Number(browserCode[5]) - 1;
  const f = /^F(\d+)$/.exec(browserCode);
  if (f) return Number(f[1]) <= 12 ? 0x39 + Number(f[1]) : 0x68 + Number(f[1]) - 13;
  return NAMED[browserCode];
}
