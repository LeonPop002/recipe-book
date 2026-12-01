import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BurnerDisplay, nextBurnerLevel } from '../components/Burners';
import { Icon } from '../components/Icon';
import { NumberInput } from '../components/Inputs';
import { Loading, Page, toast } from '../components/ui';
import { db } from '../db/db';
import { useGrills } from '../db/hooks';
import { getGrills, saveProfile } from '../db/repo';
import { LID_LABELS, THERMO_LABELS, ZONE_LABELS } from '../lib/constants';
import { fitBurners, newProfile } from '../lib/grill';
import type { CookZone, GrillProfile, LidState, ThermoSpot } from '../lib/types';

function Choice<T extends string | number | null>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            type="button"
            key={String(o.value)}
            role="radio"
            aria-checked={value === o.value}
            className={`chip-toggle${value === o.value ? ' on' : ''}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ProfileEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const grills = useGrills();
  const [draft, setDraft] = useState<GrillProfile | null | undefined>(undefined);
  const [error, setError] = useState('');
  const initialJson = useRef('');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      let p: GrillProfile | null = null;
      if (id) p = (await db.profiles.get(id)) ?? null;
      else {
        const all = await getGrills();
        const grill = all.find((g) => g.id === params.get('grill')) ?? all[0];
        if (grill) p = newProfile(grill);
      }
      if (!alive) return;
      initialJson.current = JSON.stringify(p);
      setDraft(p);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (draft === undefined || !grills) return <Loading />;
  if (draft === null) {
    return (
      <Page title="לא נמצא" back>
        <p className="empty">{id ? 'הפרופיל לא נמצא.' : 'צריך קודם להוסיף גריל.'}</p>
      </Page>
    );
  }

  const grill = grills.find((g) => g.id === draft.grillId) ?? grills[0];
  const names = grill?.burnerNames ?? [];
  const update = (patch: Partial<GrillProfile>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const onSave = async () => {
    const name = draft.name.trim();
    if (!name) {
      setError('צריך לתת שם לפרופיל');
      nameRef.current?.focus();
      return;
    }
    const saved = await saveProfile({ ...draft, name, notes: draft.notes.trim() });
    initialJson.current = JSON.stringify(draft);
    toast('הפרופיל נשמר');
    navigate(`/grill/${saved.id}`, { replace: true });
  };

  const onCancel = () => {
    if (JSON.stringify(draft) !== initialJson.current && !window.confirm('לצאת בלי לשמור את השינויים?')) return;
    if (window.history.length > 1) navigate(-1);
    else navigate(id ? `/grill/${id}` : '/grill');
  };

  return (
    <Page title={id ? 'עריכת פרופיל' : 'פרופיל חדש'}>
      <form className="edit-form" onSubmit={(e) => e.preventDefault()}>
        <section className="form-section">
          <label className="field">
            <span className="field-label">שם הפרופיל *</span>
            <input
              ref={nameRef}
              value={draft.name}
              aria-invalid={!!error}
              placeholder="למשל: עישון נמוך – עקיף"
              onChange={(e) => {
                setError('');
                update({ name: e.target.value });
              }}
            />
            {error && <span className="error">{error}</span>}
          </label>

          {grills.length > 1 && (
            <label className="field">
              <span className="field-label">גריל</span>
              <select
                value={draft.grillId}
                onChange={(e) => {
                  const g = grills.find((x) => x.id === e.target.value)!;
                  const n = g.burnerNames.length;
                  update({ grillId: g.id, burners: fitBurners(draft.burners, n), zoneSide: draft.zoneSide != null && draft.zoneSide < n ? draft.zoneSide : null });
                }}
              >
                {grills.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="field">
            <span className="field-label">מצב מבערים</span>
            <span className="hint">הקישו על מבער לשינוי</span>
            <BurnerDisplay
              burners={fitBurners(draft.burners, names.length)}
              names={names}
              size="lg"
              onToggle={(i) => update({ burners: fitBurners(draft.burners, names.length).map((l, j) => (j === i ? nextBurnerLevel(l) : l)) })}
            />
          </div>

          <Choice<LidState>
            label="מכסה"
            value={draft.lid}
            options={(['closed', 'open'] as LidState[]).map((v) => ({ value: v, label: LID_LABELS[v] }))}
            onChange={(lid) => update({ lid })}
          />
        </section>

        <section className="form-section">
          <h2>הטמפרטורה בפועל</h2>
          <NumberInput label="טמפרטורה שנמדדה" suffix="°C" value={draft.tempC} onChange={(tempC) => update({ tempC })} />
          <Choice<ThermoSpot>
            label="איפה מדדו"
            value={draft.measuredAt}
            options={(['lid', 'grate'] as ThermoSpot[]).map((v) => ({ value: v, label: THERMO_LABELS[v] }))}
            onChange={(measuredAt) => update({ measuredAt })}
          />
        </section>

        <section className="form-section">
          <h2>אזור הבישול</h2>
          <Choice<CookZone>
            label="חום"
            value={draft.zone}
            options={(['direct', 'indirect'] as CookZone[]).map((v) => ({ value: v, label: ZONE_LABELS[v] }))}
            onChange={(zone) => update({ zone })}
          />
          <Choice<number | null>
            label="מעל איזה מבער"
            value={draft.zoneSide}
            options={[{ value: null, label: 'כל הרשת' }, ...names.map((n, i) => ({ value: i, label: n }))]}
            onChange={(zoneSide) => update({ zoneSide })}
          />
        </section>

        <section className="form-section">
          <label className="field">
            <span className="field-label">הערות</span>
            <textarea
              rows={3}
              placeholder="רוח, טמפרטורה בחוץ, מגש עצים…"
              value={draft.notes}
              onChange={(e) => update({ notes: e.target.value })}
            />
          </label>
        </section>

        <div className="save-bar">
          <button type="button" className="btn ghost" onClick={onCancel}>
            ביטול
          </button>
          <button type="button" className="btn primary" onClick={onSave}>
            <Icon name="check" size={18} /> שמירה
          </button>
        </div>
      </form>
    </Page>
  );
}
