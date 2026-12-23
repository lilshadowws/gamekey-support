import { useEffect, useRef, useState } from 'preact/hooks';
import { sameLighting, type Battery, type Keyboard, type Lighting } from './protocol/keyboard';
import { SOLID } from './rb40';

const POLL_MS = 20_000;
const LEFTOVER = 'rb40-studio.battery-lights';

/** Red when empty, through yellow, to green when full. */
export const batteryHue = (percent: number) => Math.round((85 * percent) / 100);

export const batteryLights = (percent: number) => (own: Lighting): Lighting => ({
  brightness: own.brightness || 128,
  effect: SOLID,
  speed: own.speed,
  hue: batteryHue(percent),
  sat: 255,
});

/** Puts the person's lights back if the page was closed while showing the battery. */
export async function clearLeftover(kb: Keyboard): Promise<void> {
  const text = localStorage.getItem(LEFTOVER);
  if (!text) return;
  let left: { own: Lighting; shown: Lighting };
  try {
    left = JSON.parse(text);
  } catch {
    localStorage.removeItem(LEFTOVER);
    return;
  }
  // Anything else means the lights were changed since, and that choice wins.
  if (sameLighting(await kb.readLighting(), left.shown)) await kb.writeLighting(left.own);
  localStorage.removeItem(LEFTOVER);
}

/** Ends the battery lights, for example before disconnecting. */
export async function endBatteryLights(kb: Keyboard): Promise<void> {
  await kb.showTemporary(null);
  if (!kb.transport.isDemo) localStorage.removeItem(LEFTOVER);
}

/** Reads the battery now and then, and shows it on the keyboard's lights while `onLights` and on the cable. */
export function useBattery(kb: Keyboard | null, onLights: boolean, isBusy: () => boolean): Battery | null {
  const [battery, setBattery] = useState<Battery | null>(null);
  const busy = useRef(isBusy);
  busy.current = isBusy;

  useEffect(() => {
    if (!kb) {
      setBattery(null);
      return;
    }
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      let wait = POLL_MS;
      try {
        const now = await kb.readBattery();
        if (stopped) return;
        setBattery(now);
        if (onLights && now) {
          if (busy.current()) wait = 1000;
          else if (now.wired) {
            const lights = await kb.showTemporary(batteryLights(now.percent));
            if (lights && !kb.transport.isDemo) localStorage.setItem(LEFTOVER, JSON.stringify(lights));
          } else await endBatteryLights(kb);
        }
      } catch {
        // Try again next time; a real disconnect is handled elsewhere.
      }
      if (!stopped) timer = window.setTimeout(() => void tick(), wait);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (onLights) void endBatteryLights(kb).catch(() => undefined);
    };
  }, [kb, onLights]);

  return battery;
}
