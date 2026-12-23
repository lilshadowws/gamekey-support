import { describe, MACRO_KEYS, PLAIN_KEYS, type Legends } from '../protocol/keycodes';

interface Props {
  value: number;
  legends: Legends;
  modifiers?: boolean;
  label: string;
  onChange: (code: number) => void;
}

export function KeySelect({ value, legends, modifiers, label, onChange }: Props) {
  const keys = modifiers ? MACRO_KEYS : PLAIN_KEYS;
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.currentTarget.value))}>
      {!keys.some((k) => k.code === value) && <option value={value}>{value ? describe(value, legends).label : 'Choose a key'}</option>}
      {keys.map((k) => {
        const d = describe(k.code, legends);
        return <option key={k.code} value={k.code}>{d.label.length < 3 && k.title.length > 2 && legends === 'us' ? `${d.label}  ${k.title}` : modifiers && k.code >= 0xe0 ? k.title : d.label}</option>;
      })}
    </select>
  );
}
