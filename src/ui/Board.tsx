import { describe, type Legends } from '../protocol/keycodes';
import { KEYS } from '../rb40';

interface Props {
  codes: number[];
  legends: Legends;
  selected?: number | null;
  /** Keys that can be clicked; all of them when left out. */
  enabled?: (index: number) => boolean;
  /** Without this the board is a picture, not a set of buttons. */
  onSelect?: (index: number) => void;
  lit?: Set<number>;
  tested?: Set<number>;
  label?: string;
  /** Fills the board from the left, in percent. */
  level?: number;
}

/** The RB40, drawn as a see-through purple case. */
export function Board({ codes, legends, selected, enabled, onSelect, lit, tested, label, level }: Props) {
  return (
    <div class={onSelect ? 'board' : 'board still'} role={onSelect ? undefined : 'img'} aria-label={onSelect ? undefined : label}>
      <div class="plate">
        {KEYS.map((key) => {
          const d = describe(codes[key.index], legends);
          const cls = ['cap'];
          if (selected === key.index) cls.push('selected');
          if (lit?.has(key.index)) cls.push('lit');
          if (tested?.has(key.index)) cls.push('tested');
          if (level !== undefined) cls.push(((key.x + key.w / 2) / 12) * 100 <= level ? 'filled' : 'dark');
          if (d.label.length > 5) cls.push('long');
          if (d.label.length === 1) cls.push('single');
          const props = {
            class: cls.join(' '),
            style: { left: `${(key.x / 12) * 100}%`, top: `${key.y * 25}%`, width: `${(key.w / 12) * 100}%` },
            'data-key': key.index,
          };
          const face = (
            <span class="face">
              <span class="legend">{d.label}</span>
              {d.hold && <span class="hold">{d.hold}</span>}
            </span>
          );
          return onSelect ? (
            <button
              key={key.index}
              type="button"
              {...props}
              title={d.title}
              aria-label={d.title}
              aria-pressed={selected === key.index}
              disabled={enabled ? !enabled(key.index) : false}
              onClick={() => onSelect(key.index)}
            >
              {face}
            </button>
          ) : (
            <span key={key.index} {...props}>{face}</span>
          );
        })}
      </div>
    </div>
  );
}
