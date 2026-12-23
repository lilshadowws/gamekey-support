import { describe, type Legends } from '../protocol/keycodes';
import { KEYS } from '../rb40';

interface Props {
  codes: number[];
  legends: Legends;
  selected?: number | null;
  /** Keys that can be clicked; all of them when left out. */
  enabled?: (index: number) => boolean;
  glow?: string;
  onSelect: (index: number) => void;
}

export function Board({ codes, legends, selected, enabled, glow, onSelect }: Props) {
  return (
    <div class="board" style={glow ? { '--glow': glow } : undefined}>
      <div class="plate">
        {KEYS.map((key) => {
          const d = describe(codes[key.index], legends);
          return (
            <button
              key={key.index}
              type="button"
              class={`cap${selected === key.index ? ' selected' : ''}${d.label.length > 5 ? ' long' : ''}${d.label.length === 1 ? ' single' : ''}`}
              style={{ left: `${(key.x / 12) * 100}%`, top: `${key.y * 25}%`, width: `${(key.w / 12) * 100}%` }}
              title={d.title}
              aria-label={d.title}
              aria-pressed={selected === key.index}
              disabled={enabled ? !enabled(key.index) : false}
              data-key={key.index}
              onClick={() => onSelect(key.index)}
            >
              <span class="face">
                <span class="legend">{d.label}</span>
                {d.hold && <span class="hold">{d.hold}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
