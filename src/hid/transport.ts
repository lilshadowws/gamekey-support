import { RB40 } from '../rb40';

/** Anything that can answer VIA packets: a real keyboard or the simulated one. */
export interface Transport {
  readonly name: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly isDemo: boolean;
  /** Sends one command and resolves with the keyboard's reply. */
  send(bytes: number[]): Promise<Uint8Array>;
  close(): Promise<void>;
  onDisconnect(handler: () => void): void;
}

const RAW_USAGE_PAGE = 0xff60;
const RAW_USAGE = 0x61;
const REPLY_TIMEOUT_MS = 600;
const ATTEMPTS = 4;

export class KeyboardTimeoutError extends Error {
  constructor(command: number) {
    super(`The keyboard did not answer (command 0x${command.toString(16).padStart(2, '0')}).`);
    this.name = 'KeyboardTimeoutError';
  }
}

/** How many leading bytes the firmware echoes back, so late replies can't be mistaken for new ones. */
function echoedBytes(bytes: number[]): number {
  switch (bytes[0]) {
    case 0x04: // get keycode: layer, row, col
    case 0x05:
    case 0x0e: // macro buffer: offset, size
    case 0x0f:
    case 0x12: // keymap buffer: offset, size
    case 0x13:
    case 0x14: // encoder: layer, id, direction
    case 0x15:
      return 4;
    case 0x02: // keyboard value: id
      return 2;
    case 0x07: // lighting: channel, value
    case 0x08:
      return 3;
    default:
      return 1;
  }
}

export function isReplyTo(request: number[], reply: Uint8Array): boolean {
  if (reply[0] === 0xff) return true; // "unhandled"
  const n = Math.min(echoedBytes(request), request.length);
  for (let i = 0; i < n; i++) if (reply[i] !== request[i]) return false;
  return true;
}

function rawCollection(device: HIDDevice): HIDCollectionInfo | undefined {
  return device.collections.find((c) => c.usagePage === RAW_USAGE_PAGE && c.usage === RAW_USAGE);
}

export function isRb40(device: HIDDevice): boolean {
  return device.vendorId === RB40.vendorId && device.productId === RB40.productId && rawCollection(device) !== undefined;
}

export class WebHidTransport implements Transport {
  readonly isDemo = false;
  readonly name: string;
  readonly vendorId: number;
  readonly productId: number;
  private queue: Promise<unknown> = Promise.resolve();
  private listener: ((data: Uint8Array) => void) | null = null;
  private disconnectHandlers: (() => void)[] = [];
  private readonly reportId: number;
  private readonly reportSize: number;
  private closed = false;

  private constructor(private readonly device: HIDDevice) {
    this.name = device.productName || 'Keyboard';
    this.vendorId = device.vendorId;
    this.productId = device.productId;
    const report = rawCollection(device)?.outputReports?.[0];
    this.reportId = report?.reportId ?? 0;
    const bits = report?.items?.reduce((n, i) => n + (i.reportSize ?? 0) * (i.reportCount ?? 0), 0) ?? 0;
    this.reportSize = bits >= 8 ? bits / 8 : 32;
    device.addEventListener('inputreport', this.onReport);
    navigator.hid.addEventListener('disconnect', this.onGone);
  }

  static async open(device: HIDDevice): Promise<WebHidTransport> {
    if (!device.opened) await device.open();
    return new WebHidTransport(device);
  }

  private onReport = (e: HIDInputReportEvent) => {
    this.listener?.(new Uint8Array(e.data.buffer.slice(e.data.byteOffset, e.data.byteOffset + e.data.byteLength)));
  };

  private onGone = (e: HIDConnectionEvent) => {
    if (e.device !== this.device || this.closed) return;
    this.closed = true;
    this.detach();
    this.disconnectHandlers.forEach((h) => h());
  };

  private detach() {
    this.device.removeEventListener('inputreport', this.onReport);
    navigator.hid.removeEventListener('disconnect', this.onGone);
  }

  onDisconnect(handler: () => void) {
    this.disconnectHandlers.push(handler);
  }

  send(bytes: number[]): Promise<Uint8Array> {
    const run = this.queue.then(() => this.sendWithRetry(bytes));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async sendWithRetry(bytes: number[]): Promise<Uint8Array> {
    for (let attempt = 1; ; attempt++) {
      if (this.closed) throw new Error('The keyboard was unplugged.');
      try {
        return await this.exchange(bytes);
      } catch (e) {
        if (!(e instanceof KeyboardTimeoutError) || attempt >= ATTEMPTS) throw e;
      }
    }
  }

  private exchange(bytes: number[]): Promise<Uint8Array> {
    const packet = new Uint8Array(this.reportSize);
    packet.set(bytes);
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        this.listener = null;
      };
      const timer = setTimeout(() => {
        finish();
        reject(new KeyboardTimeoutError(bytes[0]));
      }, REPLY_TIMEOUT_MS);
      this.listener = (data) => {
        if (!isReplyTo(bytes, data)) return;
        finish();
        resolve(data);
      };
      this.device.sendReport(this.reportId, packet).catch((e) => {
        finish();
        reject(e);
      });
    });
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this.detach();
    await this.device.close();
  }
}

export const webHidAvailable = () => typeof navigator !== 'undefined' && 'hid' in navigator;

export async function requestKeyboard(): Promise<HIDDevice | undefined> {
  const devices = await navigator.hid.requestDevice({
    filters: [{ vendorId: RB40.vendorId, productId: RB40.productId, usagePage: RAW_USAGE_PAGE, usage: RAW_USAGE }],
  });
  return devices.find(isRb40);
}

export async function rememberedKeyboards(): Promise<HIDDevice[]> {
  return (await navigator.hid.getDevices()).filter(isRb40);
}
