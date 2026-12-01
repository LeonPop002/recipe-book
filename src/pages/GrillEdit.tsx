import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Loading, Page, toast } from '../components/ui';
import { db } from '../db/db';
import { useGrills, useProfiles } from '../db/hooks';
import { deleteGrill, saveGrill } from '../db/repo';
import { MAX_BURNERS } from '../lib/constants';
import { defaultBurnerNames, newGrill } from '../lib/grill';
import type { Grill } from '../lib/types';

/** Add or edit a grill: its name and its burners (count + names, left to right). */
export default function GrillEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const grills = useGrills();
  const profiles = useProfiles();
  const [draft, setDraft] = useState<Grill | null | undefined>(undefined);
  const [error, setError] = useState('');
  const initialJson = useRef('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const g = isNew ? newGrill() : ((await db.grills.get(id!)) ?? null);
      if (!alive) return;
      initialJson.current = JSON.stringify(g);
      setDraft(g);
    })();
    return () => {
      alive = false;
    };
  }, [id, isNew]);

  if (draft === undefined || !grills || !profiles) return <Loading />;
  if (draft === null) {
    return (
      <Page title="לא נמצא" back>
        <p className="empty">הגריל לא נמצא.</p>
      </Page>
    );
  }

  const count = draft.burnerNames.length;
  const profileCount = profiles.filter((p) => p.grillId === draft.id).length;
  const setCount = (n: number) => {
    const defaults = defaultBurnerNames(n);
    // Keep names the user typed; default names follow the new count (3 → שמאל/אמצע/ימין).
    const custom = JSON.stringify(draft.burnerNames) !== JSON.stringify(defaultBurnerNames(count));
    setDraft({ ...draft, burnerNames: custom ? defaults.map((d, i) => draft.burnerNames[i] ?? d) : defaults });
  };

  const onSave = async () => {
    const name = draft.name.trim();
    if (!name) return setError('צריך לתת שם לגריל');
    const burnerNames = draft.burnerNames.map((n, i) => n.trim() || String(i + 1));
    if (!isNew && burnerNames.length < (grills.find((g) => g.id === draft.id)?.burnerNames.length ?? 0) && profileCount) {
      if (!window.confirm('יש פחות מבערים מקודם. בפרופילים של הגריל יימחק המצב של המבערים שהוסרו. להמשיך?')) return;
    }
    await saveGrill({ ...draft, name, burnerNames });
    initialJson.current = JSON.stringify(draft);
    toast('הגריל נשמר');
    navigate('/grill', { replace: true });
  };

  const onCancel = () => {
    if (JSON.stringify(draft) !== initialJson.current && !window.confirm('לצאת בלי לשמור את השינויים?')) return;
    if (window.history.length > 1) navigate(-1);
    else navigate('/grill');
  };

  const onDelete = async () => {
    const msg = profileCount
      ? `למחוק את "${draft.name}" ואת ${profileCount} הפרופילים שלו? מתכונים שמקושרים אליהם ישמרו את מצב המבערים.`
      : `למחוק את "${draft.name}"?`;
    if (!window.confirm(msg)) return;
    await deleteGrill(draft.id);
    toast('הגריל נמחק');
    navigate('/grill', { replace: true });
  };

  return (
    <Page title={isNew ? 'גריל חדש' : 'עריכת גריל'}>
      <form className="edit-form" onSubmit={(e) => e.preventDefault()}>
        <section className="form-section">
          <label className="field">
            <span className="field-label">שם הגריל *</span>
            <input
              value={draft.name}
              aria-invalid={!!error}
              placeholder="למשל: Weber Spirit 310"
              onChange={(e) => {
                setError('');
                setDraft({ ...draft, name: e.target.value });
              }}
            />
            {error && <span className="error">{error}</span>}
          </label>

          <div className="field inline">
            <span className="field-label">מספר מבערים</span>
            <div className="stepper" role="group" aria-label="מספר מבערים">
              <button type="button" aria-label="פחות מבערים" disabled={count <= 1} onClick={() => setCount(count - 1)}>
                <Icon name="minus" size={18} />
              </button>
              <span className="stepper-value" data-testid="burner-count">
                {count}
              </span>
              <button type="button" aria-label="יותר מבערים" disabled={count >= MAX_BURNERS} onClick={() => setCount(count + 1)}>
                <Icon name="plus" size={18} />
              </button>
            </div>
          </div>

          <fieldset className="field burner-names">
            <legend className="field-label">שמות המבערים, משמאל לימין</legend>
            <div className="burner-name-inputs">
              {draft.burnerNames.map((n, i) => (
                <input
                  key={i}
                  aria-label={`שם מבער ${i + 1}`}
                  value={n}
                  onChange={(e) => setDraft({ ...draft, burnerNames: draft.burnerNames.map((x, j) => (j === i ? e.target.value : x)) })}
                />
              ))}
            </div>
          </fieldset>
        </section>

        {!isNew &&
          (grills.length > 1 ? (
            <button type="button" className="btn danger ghost full" onClick={onDelete}>
              <Icon name="trash" size={18} /> מחיקת הגריל
            </button>
          ) : (
            <p className="muted small center">זה הגריל היחיד, ולכן אי אפשר למחוק אותו.</p>
          ))}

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
