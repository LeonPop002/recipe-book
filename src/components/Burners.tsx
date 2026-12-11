import { BURNER_LABELS, BURNER_LEVELS, DEFAULT_BURNER_NAMES } from '../lib/constants';
import type { BurnerLevel } from '../lib/types';

const FLAME_SCALE: Record<BurnerLevel, number> = { off: 0, low: 0.4, 'low-medium': 0.56, medium: 0.72, 'medium-high': 0.86, high: 1 };

function tongue(x: number, height: number) {
  const top = 34 - height;
  return `M${x} 34 C${x - 6} 29 ${x - 4} ${top + 9} ${x} ${top} C${x + 4} ${top + 9} ${x + 6} 29 ${x} 34 Z`;
}

/** A gas burner drawn from above: a bar, with flames whose size shows the level. */
function BurnerIcon({ level }: { level: BurnerLevel }) {
  const s = FLAME_SCALE[level];
  return (
    <svg viewBox="0 0 40 40" className="burner-icon" aria-hidden="true">
      {s > 0 && (
        <g className="flames">
          <path d={tongue(11, 18 * s)} />
          <path d={tongue(20, 26 * s)} />
          <path d={tongue(29, 18 * s)} />
        </g>
      )}
      <rect x="4" y="33" width="32" height="4" rx="2" className="burner-bar" />
    </svg>
  );
}

interface BurnerDisplayProps {
  burners: BurnerLevel[];
  names?: string[];
  size?: 'sm' | 'md' | 'lg';
  onToggle?: (index: number) => void;
}

/**
 * Shows burner states left-to-right as they physically sit on the grill
 * (the row is always LTR so "שמאל" is on the left even in an RTL page).
 */
export function BurnerDisplay({ burners, names = DEFAULT_BURNER_NAMES, size = 'md', onToggle }: BurnerDisplayProps) {
  return (
    <div className={`burners burners-${size}`} role="group" aria-label="מצב מבערים">
      {burners.map((lvl, i) => {
        const name = names[i] ?? String(i + 1);
        const label = `מבער ${name}: ${BURNER_LABELS[lvl]}`;
        const inner = (
          <>
            <BurnerIcon level={lvl} />
            <span className="burner-name">{name}</span>
            <span className="burner-level">{BURNER_LABELS[lvl]}</span>
          </>
        );
        return onToggle ? (
          <button type="button" key={i} className={`burner lvl-${lvl}`} aria-label={label} onClick={() => onToggle(i)}>
            {inner}
          </button>
        ) : (
          <div key={i} className={`burner lvl-${lvl}`} role="img" aria-label={label}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

export function nextBurnerLevel(level: BurnerLevel): BurnerLevel {
  return BURNER_LEVELS[(BURNER_LEVELS.indexOf(level) + 1) % BURNER_LEVELS.length];
}

/** Editable burners: tap a burner to cycle כבוי → נמוך → נמוך-בינוני → בינוני → בינוני-גבוה → גבוה. */
export function BurnerEditor({ value, onChange, label = 'מצב מבערים' }: { value: BurnerLevel[] | null; onChange: (v: BurnerLevel[] | null) => void; label?: string }) {
  if (!value) {
    return (
      <button type="button" className="chip-btn" onClick={() => onChange(['off', 'off', 'off'])}>
        🔥 + {label}
      </button>
    );
  }
  return (
    <div className="burner-editor">
      <div className="burner-editor-head">
        <span className="field-label">{label}</span>
        <span className="hint">הקישו על מבער לשינוי</span>
        <button type="button" className="link-btn" onClick={() => onChange(null)}>
          הסרה
        </button>
      </div>
      <BurnerDisplay burners={value} onToggle={(i) => onChange(value.map((l, j) => (j === i ? nextBurnerLevel(l) : l)))} />
    </div>
  );
}
