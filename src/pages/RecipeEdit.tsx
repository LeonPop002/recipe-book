import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BurnerEditor } from '../components/Burners';
import { ProfileLink } from '../components/Grill';
import { Icon } from '../components/Icon';
import { DurationInput, NumberInput, QtyInput, Stars, TagInput } from '../components/Inputs';
import { SortableList } from '../components/SortableList';
import { Loading, Page, toast } from '../components/ui';
import { db } from '../db/db';
import { useCategories, useGrills, useProfiles, useRecipes, useSettings } from '../db/hooks';
import { saveRecipe } from '../db/repo';
import { suggestCategory } from '../lib/classify';
import { EQUIPMENT, SOURCE_LABELS } from '../lib/constants';
import type { ImportState } from './Import';
import { blankRecipeDraft, cleanRecipe, newGroup, newIngredient, newStep } from '../lib/model';
import { allTags } from '../lib/search';
import { formatDuration, totalMinutes } from '../lib/time';
import type { Ingredient, IngredientGroup, Recipe, SourceType, Step } from '../lib/types';

export default function RecipeEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const imported = (!id && (location.state as ImportState | null)) || null;
  const categories = useCategories();
  const settings = useSettings();
  const recipes = useRecipes();
  const profiles = useProfiles();
  const grills = useGrills();

  const [draft, setDraft] = useState<Recipe | null | undefined>(undefined);
  const [pendingTag, setPendingTag] = useState('');
  const [error, setError] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const initialJson = useRef('');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const r = id ? await db.recipes.get(id) : (imported?.draft ?? blankRecipeDraft());
      if (!alive) return;
      const d = r ? structuredClone(r) : null;
      if (d && d.ingredientGroups.length === 0) d.ingredientGroups = [newGroup('', [newIngredient()])];
      if (d && d.steps.length === 0) d.steps = [newStep()];
      // An imported draft is unsaved work: leaving should ask, so the baseline is a blank recipe.
      initialJson.current = imported ? '' : JSON.stringify(d);
      setDraft(d);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, location.key]);

  if (draft === undefined || !categories || !settings || !recipes || !profiles || !grills) return <Loading />;
  if (draft === null) {
    return (
      <Page title="לא נמצא" back>
        <p className="empty">המתכון לא נמצא.</p>
      </Page>
    );
  }

  const update = (patch: Partial<Recipe>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  /* ----- ingredients ----- */
  const setGroups = (fn: (groups: IngredientGroup[]) => IngredientGroup[]) =>
    setDraft((d) => (d ? { ...d, ingredientGroups: fn(d.ingredientGroups) } : d));
  const updateGroup = (gid: string, patch: Partial<IngredientGroup>) =>
    setGroups((gs) => gs.map((g) => (g.id === gid ? { ...g, ...patch } : g)));
  const updateIngredient = (gid: string, iid: string, patch: Partial<Ingredient>) =>
    setGroups((gs) => gs.map((g) => (g.id === gid ? { ...g, items: g.items.map((i) => (i.id === iid ? { ...i, ...patch } : i)) } : g)));
  const addIngredient = (gid: string) => {
    const ing = newIngredient();
    setFocusId(ing.id);
    setGroups((gs) => gs.map((g) => (g.id === gid ? { ...g, items: [...g.items, ing] } : g)));
  };
  const removeIngredient = (gid: string, iid: string) =>
    setGroups((gs) => gs.map((g) => (g.id === gid ? { ...g, items: g.items.filter((i) => i.id !== iid) } : g)));
  const addGroup = () => {
    const ing = newIngredient();
    setFocusId(ing.id);
    setGroups((gs) => [...gs, newGroup('', [ing])]);
  };
  const removeGroup = (g: IngredientGroup) => {
    if (g.items.some((i) => i.name.trim()) && !window.confirm(`למחוק את הקבוצה${g.title ? ` "${g.title}"` : ''} עם כל המצרכים שלה?`)) return;
    setGroups((gs) => gs.filter((x) => x.id !== g.id));
  };

  /* ----- steps ----- */
  const setSteps = (fn: (steps: Step[]) => Step[]) => setDraft((d) => (d ? { ...d, steps: fn(d.steps) } : d));
  const updateStep = (sid: string, patch: Partial<Step>) => setSteps((ss) => ss.map((s) => (s.id === sid ? { ...s, ...patch } : s)));
  const addStep = () => {
    const st = newStep();
    setFocusId(st.id);
    setSteps((ss) => [...ss, st]);
  };

  /* ----- save / cancel ----- */
  const onSave = async () => {
    const tags = pendingTag.trim() ? [...draft.tags, ...pendingTag.split(',')] : draft.tags;
    const cleaned = cleanRecipe({ ...draft, tags });
    if (!cleaned.name) {
      setError('צריך לתת שם למתכון');
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (!cleaned.servings || cleaned.servings < 1) cleaned.servings = 1;
    const saved = await saveRecipe(cleaned);
    initialJson.current = JSON.stringify(draft);
    toast('המתכון נשמר');
    navigate(`/recipe/${saved.id}`, { replace: true });
  };

  const onCancel = () => {
    if (JSON.stringify(draft) !== initialJson.current && !window.confirm('לצאת בלי לשמור את השינויים?')) return;
    if (window.history.length > 1) navigate(-1);
    else navigate(id ? `/recipe/${id}` : '/');
  };

  const isLinked = (pid: string | null) => !!pid && profiles.some((p) => p.id === pid);
  const total = totalMinutes(draft);
  const units = settings.units;
  const suggestion = draft.categoryId ? null : suggestCategory(draft, categories);
  const suggestedCat = suggestion && categories.find((c) => c.id === suggestion.categoryId);
  const autoCat =
    imported?.autoCategory && imported.autoCategory.categoryId === draft.categoryId
      ? categories.find((c) => c.id === imported.autoCategory!.categoryId)
      : null;

  return (
    <Page title={id ? 'עריכת מתכון' : 'מתכון חדש'}>
      {/* No implicit submit: the phone keyboard's "Go" must not save a half-written recipe. */}
      <form className="edit-form" onSubmit={(e) => e.preventDefault()}>
        <datalist id="units">
          {units.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        {imported ? (
          <div className="notice" role="status">
            <b>המתכון פוענח מטקסט.</b> בדקו את הפרטים ושמרו.
            {imported.warnings.length > 0 && (
              <ul className="warnings">
                {imported.warnings.map((w) => (
                  <li key={w}>⚠️ {w}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          !id && (
            <Link to="/import" className="import-link">
              <Icon name="clipboard" size={16} /> יש לך מתכון מצ׳אט? ייבוא מטקסט
            </Link>
          )
        )}

        {/* ----- basics ----- */}
        <section className="form-section">
          <label className="field">
            <span className="field-label">שם המתכון *</span>
            <input
              ref={nameRef}
              value={draft.name}
              aria-invalid={!!error}
              placeholder="למשל: בריסקט מעושן"
              onChange={(e) => {
                setError('');
                update({ name: e.target.value });
              }}
            />
            {error && <span className="error">{error}</span>}
          </label>

          <div className="field">
            <span className="field-label" id="category-label">
              קטגוריה
            </span>
            <select aria-labelledby="category-label" value={draft.categoryId ?? ''} onChange={(e) => update({ categoryId: e.target.value || null })}>
              <option value="">ללא קטגוריה</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
            {suggestedCat && (
              <span className="suggestion">
                <button type="button" className="chip-btn suggest" onClick={() => update({ categoryId: suggestedCat.id })}>
                  💡 הצעה: {suggestedCat.icon} {suggestedCat.name}
                </button>
                <span className="hint">לפי: {suggestion!.matched.join(', ')}</span>
              </span>
            )}
            {autoCat && <span className="hint">נבחרה אוטומטית לפי: {imported!.autoCategory!.matched.join(', ')}</span>}
          </div>

          <TagInput
            value={draft.tags}
            onChange={(tags) => update({ tags })}
            suggestions={allTags(recipes)}
            pending={pendingTag}
            onPendingChange={setPendingTag}
          />

          <div className="field">
            <span className="field-label">ציוד</span>
            <div className="chips" role="group" aria-label="ציוד">
              {EQUIPMENT.map((e) => {
                const on = draft.equipment.includes(e.id);
                return (
                  <button
                    type="button"
                    key={e.id}
                    className={`chip-toggle${on ? ' on' : ''}`}
                    aria-pressed={on}
                    onClick={() => update({ equipment: on ? draft.equipment.filter((x) => x !== e.id) : [...draft.equipment, e.id] })}
                  >
                    {e.icon} {e.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field inline">
            <span className="field-label">דירוג</span>
            <Stars value={draft.rating} onChange={(rating) => update({ rating })} size={26} />
            <label className="check">
              <input type="checkbox" checked={draft.favorite} onChange={(e) => update({ favorite: e.target.checked })} />
              מועדף
            </label>
          </div>
        </section>

        {/* ----- heat ----- */}
        <section className="form-section">
          <h2>חום</h2>
          <NumberInput label="טמפרטורה כללית" suffix="°C" value={draft.tempC} onChange={(tempC) => update({ tempC })} />
          <div className="step-extras">
            <ProfileLink
              value={draft.grillProfileId}
              burners={draft.burners}
              tempC={draft.tempC}
              profiles={profiles}
              grills={grills}
              label="פרופיל גריל"
              onLink={(grillProfileId, burners) => update({ grillProfileId, burners })}
            />
          </div>
          {!isLinked(draft.grillProfileId) && (
            <BurnerEditor value={draft.burners} onChange={(burners) => update({ burners })} label="מצב מבערים כללי" />
          )}
        </section>

        {/* ----- times & servings ----- */}
        <section className="form-section">
          <h2>זמנים ומנות</h2>
          <DurationInput label="זמן הכנה" value={draft.prepMin} onChange={(prepMin) => update({ prepMin })} />
          <DurationInput label="זמן בישול" value={draft.cookMin} onChange={(cookMin) => update({ cookMin })} />
          <DurationInput label="זמן מנוחה" value={draft.restMin} onChange={(restMin) => update({ restMin })} />
          <p className="total-line" data-testid="total-time">
            זמן כולל: <b>{total != null ? formatDuration(total) : '—'}</b>
          </p>
          <NumberInput label="מספר מנות" min={1} value={draft.servings} onChange={(v) => update({ servings: v ?? 0 })} />
        </section>

        {/* ----- ingredients ----- */}
        <section className="form-section">
          <h2>מצרכים</h2>
          {draft.ingredientGroups.map((g) => (
            <div key={g.id} className="group-edit">
              <div className="group-head">
                <input
                  className="group-title"
                  aria-label="שם הקבוצה"
                  placeholder="שם הקבוצה (לא חובה, למשל: לרוטב)"
                  value={g.title}
                  onChange={(e) => updateGroup(g.id, { title: e.target.value })}
                />
                {draft.ingredientGroups.length > 1 && (
                  <button type="button" className="icon-btn" aria-label="מחיקת הקבוצה" onClick={() => removeGroup(g)}>
                    <Icon name="trash" size={18} />
                  </button>
                )}
              </div>
              <SortableList
                items={g.items}
                onReorder={(items) => updateGroup(g.id, { items })}
                renderItem={(ing, handle) => (
                  <div className="ing-row">
                    {handle}
                    <input
                      className="ing-name"
                      aria-label="מצרך"
                      placeholder="מצרך"
                      enterKeyHint="next"
                      autoFocus={ing.id === focusId}
                      value={ing.name}
                      onChange={(e) => updateIngredient(g.id, ing.id, { name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addIngredient(g.id);
                        }
                      }}
                    />
                    <button type="button" className="icon-btn small" aria-label="מחיקת המצרך" onClick={() => removeIngredient(g.id, ing.id)}>
                      <Icon name="x" size={16} />
                    </button>
                    <QtyInput value={ing.qty} onChange={(qty) => updateIngredient(g.id, ing.id, { qty })} />
                    <input
                      className="unit"
                      aria-label="יחידה"
                      placeholder="יחידה"
                      list="units"
                      value={ing.unit}
                      onChange={(e) => updateIngredient(g.id, ing.id, { unit: e.target.value })}
                    />
                    <input
                      className="ing-note-input"
                      aria-label="הערה למצרך"
                      placeholder="הערה (לא חובה)"
                      value={ing.note}
                      onChange={(e) => updateIngredient(g.id, ing.id, { note: e.target.value })}
                    />
                  </div>
                )}
              />
              <button type="button" className="chip-btn" onClick={() => addIngredient(g.id)}>
                <Icon name="plus" size={16} /> מצרך
              </button>
            </div>
          ))}
          <button type="button" className="btn ghost small" onClick={addGroup}>
            <Icon name="plus" size={16} /> קבוצת מצרכים
          </button>
        </section>

        {/* ----- steps ----- */}
        <section className="form-section">
          <h2>שלבים</h2>
          <SortableList
            items={draft.steps}
            onReorder={(steps) => update({ steps })}
            className="steps-edit"
            renderItem={(st, handle, idx) => (
              <div className="step-edit">
                <div className="step-edit-head">
                  {handle}
                  <span className="step-num">{idx + 1}</span>
                  <span className="spacer" />
                  <button
                    type="button"
                    className="icon-btn small"
                    aria-label={`מחיקת שלב ${idx + 1}`}
                    onClick={() => setSteps((ss) => ss.filter((s) => s.id !== st.id))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <textarea
                  aria-label={`שלב ${idx + 1}`}
                  rows={3}
                  placeholder="מה עושים בשלב הזה?"
                  autoFocus={st.id === focusId}
                  value={st.text}
                  onChange={(e) => updateStep(st.id, { text: e.target.value })}
                />
                <div className="step-extras">
                  {st.timerMin != null ? (
                    <div className="extra">
                      <DurationInput label="טיימר" value={st.timerMin} onChange={(timerMin) => updateStep(st.id, { timerMin: timerMin ?? 0 })} />
                      <button type="button" className="link-btn" onClick={() => updateStep(st.id, { timerMin: null })}>
                        הסרה
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="chip-btn" onClick={() => updateStep(st.id, { timerMin: 0 })}>
                      ⏱️ + טיימר
                    </button>
                  )}
                  {st.tempC != null ? (
                    <div className="extra">
                      <NumberInput label="טמפרטורה" suffix="°C" value={st.tempC} onChange={(tempC) => updateStep(st.id, { tempC: tempC ?? 0 })} />
                      <button type="button" className="link-btn" onClick={() => updateStep(st.id, { tempC: null })}>
                        הסרה
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="chip-btn" onClick={() => updateStep(st.id, { tempC: draft.tempC ?? 0 })}>
                      🌡️ + טמפרטורה
                    </button>
                  )}
                  <ProfileLink
                    value={st.grillProfileId}
                    burners={st.burners}
                    tempC={st.tempC}
                    profiles={profiles}
                    grills={grills}
                    label="פרופיל גריל"
                    selectLabel={`פרופיל גריל לשלב ${idx + 1}`}
                    onLink={(grillProfileId, burners) => updateStep(st.id, { grillProfileId, burners })}
                  />
                  {!isLinked(st.grillProfileId) && (
                    <BurnerEditor value={st.burners} onChange={(burners) => updateStep(st.id, { burners })} />
                  )}
                </div>
              </div>
            )}
          />
          <button type="button" className="btn ghost small" onClick={addStep}>
            <Icon name="plus" size={16} /> שלב
          </button>
        </section>

        {/* ----- notes & source ----- */}
        <section className="form-section">
          <label className="field">
            <span className="field-label">הערות</span>
            <textarea rows={4} value={draft.notes} onChange={(e) => update({ notes: e.target.value })} />
          </label>
          <div className="field source-field">
            <span className="field-label">מקור</span>
            <select
              aria-label="סוג מקור"
              value={draft.source.type}
              onChange={(e) => update({ source: { ...draft.source, type: e.target.value as SourceType } })}
            >
              {(Object.keys(SOURCE_LABELS) as SourceType[]).map((k) => (
                <option key={k} value={k}>
                  {SOURCE_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              aria-label="פרטי המקור"
              dir={draft.source.type === 'link' ? 'ltr' : undefined}
              inputMode={draft.source.type === 'link' ? 'url' : undefined}
              placeholder={draft.source.type === 'link' ? 'https://…' : 'פרטים (לא חובה)'}
              value={draft.source.value}
              onChange={(e) => update({ source: { ...draft.source, value: e.target.value } })}
            />
          </div>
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
