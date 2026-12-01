import { type KeyboardEvent, useEffect, useState } from 'react';
import { formatQuantity, parseQuantity } from '../lib/quantity';
import { Icon } from './Icon';

/** Star rating. Tapping the current rating again clears it. */
export function Stars({ value, onChange, size = 20 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  if (!onChange) {
    if (!value) return null;
    return (
      <span className="stars" role="img" aria-label={`דירוג ${value} מתוך 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Icon key={n} name="star" size={size} filled={n <= value} className={n <= value ? 'on' : 'off'} />
        ))}
      </span>
    );
  }
  return (
    <span className="stars stars-edit" role="group" aria-label="דירוג">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          aria-label={`דירוג ${n}`}
          aria-pressed={n <= value}
          onClick={() => onChange(n === value ? 0 : n)}
        >
          <Icon name="star" size={size} filled={n <= value} className={n <= value ? 'on' : 'off'} />
        </button>
      ))}
    </span>
  );
}

/** Integer input bound to number | null. */
export function NumberInput({
  value,
  onChange,
  label,
  suffix,
  min = 0,
  className,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  suffix?: string;
  min?: number;
  className?: string;
}) {
  return (
    <label className={`field num-field ${className ?? ''}`}>
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          value={value ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === '' ? null : Number(v));
          }}
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </span>
    </label>
  );
}

/** Duration as hours + minutes, stored as minutes (null when empty). */
export function DurationInput({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  const h = value != null ? Math.floor(value / 60) : null;
  const m = value != null ? value % 60 : null;
  const set = (nh: number | null, nm: number | null) => {
    if (nh == null && nm == null) return onChange(null);
    onChange(Math.max(0, (nh ?? 0) * 60 + (nm ?? 0)));
  };
  return (
    <fieldset className="field duration">
      <legend className="field-label">{label}</legend>
      <span className="input-wrap">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={`${label} – שעות`}
          value={h ? h : ''}
          placeholder="0"
          onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value), m)}
        />
        <span className="suffix">ש'</span>
      </span>
      <span className="input-wrap">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={`${label} – דקות`}
          value={m ?? ''}
          placeholder="0"
          onChange={(e) => set(h, e.target.value === '' ? null : Number(e.target.value))}
        />
        <span className="suffix">ד'</span>
      </span>
    </fieldset>
  );
}

/** Quantity text input that accepts fractions ("1/2", "1½") and reports a number. */
export function QtyInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(formatQuantity(value));
  useEffect(() => {
    // Sync when the value changes from outside (e.g. reorder), but don't fight the user's typing.
    if (parseQuantity(text) !== value) setText(formatQuantity(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="qty"
      inputMode="decimal"
      aria-label="כמות"
      placeholder="כמות"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseQuantity(e.target.value));
      }}
    />
  );
}

/** Tags as chips; Enter or comma adds the typed tag. */
export function TagInput({
  value,
  onChange,
  suggestions,
  pending,
  onPendingChange,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
  pending: string;
  onPendingChange: (s: string) => void;
}) {
  const add = (raw: string) => {
    const parts = raw.split(/[,،]/).map((t) => t.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...value, ...parts])]);
    onPendingChange('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add(pending);
    } else if (e.key === 'Backspace' && !pending && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div className="field">
      <span className="field-label">תגיות</span>
      <div className="tag-input">
        {value.map((t) => (
          <span key={t} className="chip">
            {t}
            <button type="button" aria-label={`הסרת התגית ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>
              <Icon name="x" size={14} />
            </button>
          </span>
        ))}
        <input
          aria-label="תגית חדשה"
          list="tag-suggestions"
          placeholder={value.length ? '' : 'למשל: בקר, ארוחת שישי'}
          value={pending}
          onChange={(e) => {
            const v = e.target.value;
            if (v.includes(',')) add(v);
            else onPendingChange(v);
          }}
          onKeyDown={onKey}
          onBlur={() => pending.trim() && add(pending)}
        />
        <datalist id="tag-suggestions">
          {suggestions.filter((s) => !value.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
    </div>
  );
}
