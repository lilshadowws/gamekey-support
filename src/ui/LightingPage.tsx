import type { Battery, Lighting } from '../protocol/keyboard';
import type { Legends } from '../protocol/keycodes';
import { EFFECTS, SOLID } from '../rb40';
import { Board } from './Board';
import { fromHex, toHex } from './colour';

const SWATCHES: [string, number, number][] = [
  ['White', 0, 0], ['Red', 0, 255], ['Orange', 18, 255], ['Yellow', 40, 255], ['Green', 85, 255], ['Turquoise', 122, 255],
  ['Blue', 165, 255], ['Purple', 195, 255], ['Pink', 230, 200],
];

interface Props {
  value: Lighting;
  onChange: (next: Lighting) => void;
  battery: Battery | null;
  batteryOn: boolean;
  onBattery: (on: boolean) => void;
  keymap: number[];
  legends: Legends;
}

export function LightingPage({ value, onChange, battery, batteryOn, onBattery, keymap, legends }: Props) {
  const set = (part: Partial<Lighting>) => onChange({ ...value, ...part });
  const colour = toHex(value.hue, value.sat);
  return (
    <>
    <section class="panel lighting">
      <h2>One colour</h2>
      <div class="swatches">
        {SWATCHES.map(([name, hue, sat]) => (
          <button
            type="button"
            key={name}
            title={name}
            aria-label={name}
            class={value.effect === SOLID && value.hue === hue && value.sat === sat ? 'swatch on' : 'swatch'}
            style={{ background: toHex(hue, sat) }}
            onClick={() => set({ hue, sat, effect: SOLID })}
          />
        ))}
        <label class="swatch custom" title="Any colour" style={{ background: colour }}>
          <input type="color" aria-label="Any colour" value={colour} onInput={(e) => set({ ...fromHex(e.currentTarget.value), effect: SOLID })} />
          <span>+</span>
        </label>
      </div>
      <label class="slider">
        <span>Brightness</span>
        <input type="range" min={0} max={255} value={value.brightness} onInput={(e) => set({ brightness: Number(e.currentTarget.value) })} />
        <output>{Math.round((value.brightness / 255) * 100)}%</output>
      </label>

      <h2>Effects</h2>
      <p class="hint">Some names may not match your keyboard.</p>
      <div class="codes effects">
        {EFFECTS.map((name, i) => (
          <button type="button" key={i} class={value.effect === i ? 'code on' : 'code'} onClick={() => set({ effect: i })}>{name}</button>
        ))}
        {value.effect >= EFFECTS.length && <button type="button" class="code on">Effect {value.effect}</button>}
      </div>
      <label class="slider">
        <span>Speed</span>
        <input type="range" min={0} max={255} value={value.speed} onInput={(e) => set({ speed: Number(e.currentTarget.value) })} />
        <output>{Math.round((value.speed / 255) * 100)}%</output>
      </label>
    </section>
    {battery && (
      <section class="panel battery">
        <header>
          <div>
            <h2>Battery {battery.percent}%</h2>
            <p class="hint">{battery.wired ? 'Plugged in' : 'Not in wired mode'}</p>
          </div>
          <label class="switch">
            <input type="checkbox" checked={batteryOn} onChange={(e) => onBattery(e.currentTarget.checked)} />
            <span>Show it on the keyboard while plugged in</span>
          </label>
        </header>
        <Board codes={keymap} legends={legends} level={battery.percent} label={`Battery ${battery.percent}%`} />
        <p class="hint">The keyboard's own lights go from red (empty) to green (full) while this app is open. Your colours come back when you turn it off.</p>
      </section>
    )}
    </>
  );
}
