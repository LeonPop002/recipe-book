import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BurnerDisplay } from '../components/Burners';
import { ProfileSummary } from '../components/Grill';
import { Icon } from '../components/Icon';
import { Stars } from '../components/Inputs';
import { Loading, Page, toast } from '../components/ui';
import { useCategories, useGrills, useProfiles, useRecipe } from '../db/hooks';
import { deleteRecipe, patchRecipe } from '../db/repo';
import { EQUIPMENT, SOURCE_LABELS } from '../lib/constants';
import { safeUrl } from '../lib/model';
import { formatQuantity, scaleQuantity } from '../lib/quantity';
import { formatDuration, totalMinutes } from '../lib/time';
import type { Step } from '../lib/types';

export default function RecipeView() {
  const { id } = useParams();
  const recipe = useRecipe(id);
  const categories = useCategories();
  const profiles = useProfiles();
  const grills = useGrills();
  const navigate = useNavigate();
  const [servings, setServings] = useState<number | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  if (recipe === undefined || !categories || !profiles || !grills) return <Loading />;
  if (recipe === null) {
    return (
      <Page title="לא נמצא" back>
        <div className="empty">
          <p>המתכון לא נמצא.</p>
          <Link to="/recipes" className="btn">לרשימת המתכונים</Link>
        </div>
      </Page>
    );
  }

  const category = categories.find((c) => c.id === recipe.categoryId);
  const profileOf = (pid: string | null) => (pid ? profiles.find((p) => p.id === pid) : undefined);
  const grillOf = (gid: string) => grills.find((g) => g.id === gid);
  const recipeProfile = profileOf(recipe.grillProfileId);
  /** A step's linked profile, or its own burner setting. A link to a deleted profile falls back to the burners. */
  const stepHeat = (st: Step) => {
    const p = profileOf(st.grillProfileId);
    if (p) return <ProfileSummary profile={p} grill={grillOf(p.grillId)} size="sm" />;
    return st.burners ? <BurnerDisplay burners={st.burners} size="sm" /> : null;
  };
  const s = servings ?? recipe.servings;
  const total = totalMinutes(recipe);
  const link = recipe.source.type === 'link' ? safeUrl(recipe.source.value) : null;
  const times = [
    { label: 'הכנה', v: recipe.prepMin },
    { label: 'בישול', v: recipe.cookMin },
    { label: 'מנוחה', v: recipe.restMin },
  ].filter((t) => t.v != null);

  const toggleCheck = (ingId: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(ingId)) next.delete(ingId);
      else next.add(ingId);
      return next;
    });

  const onDelete = async () => {
    if (!window.confirm(`למחוק את "${recipe.name}"? אי אפשר לבטל.`)) return;
    await deleteRecipe(recipe.id);
    toast('המתכון נמחק');
    navigate('/recipes', { replace: true });
  };

  return (
    <Page
      title=""
      back
      actions={
        <>
          <button
            type="button"
            className={`icon-btn${recipe.favorite ? ' fav-on' : ''}`}
            aria-label={recipe.favorite ? 'הסרה מהמועדפים' : 'הוספה למועדפים'}
            aria-pressed={recipe.favorite}
            onClick={() => patchRecipe(recipe.id, { favorite: !recipe.favorite })}
          >
            <Icon name="heart" filled={recipe.favorite} />
          </button>
          <Link to={`/recipe/${recipe.id}/edit`} className="icon-btn" aria-label="עריכה">
            <Icon name="edit" />
          </Link>
        </>
      }
    >
      <article className="recipe">
        {recipe.image && <img className="recipe-image" src={recipe.image} alt="" />}
        <h1 className="recipe-title">{recipe.name}</h1>

        <div className="recipe-head">
          {category && (
            <Link to={`/recipes?cat=${encodeURIComponent(category.id)}`} className="chip">
              {category.icon} {category.name}
            </Link>
          )}
          {recipe.equipment.map((e) => {
            const eqp = EQUIPMENT.find((x) => x.id === e);
            return (
              <span key={e} className="chip muted">
                {eqp?.icon} {eqp?.label}
              </span>
            );
          })}
        </div>
        <Stars value={recipe.rating} onChange={(rating) => patchRecipe(recipe.id, { rating })} size={24} />

        <div className="facts">
          {recipe.tempC != null && (
            <div className="fact">
              <Icon name="thermo" size={18} />
              <span className="fact-value">{recipe.tempC}°C</span>
              <span className="fact-label">טמפרטורה</span>
            </div>
          )}
          {times.map((t) => (
            <div className="fact" key={t.label}>
              <Icon name="clock" size={18} />
              <span className="fact-value">{formatDuration(t.v)}</span>
              <span className="fact-label">{t.label}</span>
            </div>
          ))}
          {total != null && times.length > 1 && (
            <div className="fact total">
              <Icon name="clock" size={18} />
              <span className="fact-value">{formatDuration(total)}</span>
              <span className="fact-label">זמן כולל</span>
            </div>
          )}
        </div>

        <Link to={`/recipe/${recipe.id}/cook${s !== recipe.servings ? `?s=${s}` : ''}`} className="btn primary full cook-start">
          <Icon name="flame" size={20} /> התחל לבשל
        </Link>

        {recipeProfile ? (
          <section className="section card">
            <h2>פרופיל גריל</h2>
            <ProfileSummary profile={recipeProfile} grill={grillOf(recipeProfile.grillId)} size="lg" showGrill={grills.length > 1} />
          </section>
        ) : (
          recipe.burners && (
            <section className="section card">
              <h2>מצב מבערים</h2>
              <BurnerDisplay burners={recipe.burners} size="lg" />
            </section>
          )
        )}

        <section className="section">
          <div className="section-head">
            <h2>מצרכים</h2>
            <div className="stepper" role="group" aria-label="מספר מנות">
              <button type="button" aria-label="פחות מנות" onClick={() => setServings(Math.max(1, s - 1))} disabled={s <= 1}>
                <Icon name="minus" size={18} />
              </button>
              <span className="stepper-value" data-testid="servings">
                {s} מנות
              </span>
              <button type="button" aria-label="יותר מנות" onClick={() => setServings(s + 1)}>
                <Icon name="plus" size={18} />
              </button>
            </div>
          </div>
          {servings != null && servings !== recipe.servings && (
            <button type="button" className="link-btn" onClick={() => setServings(null)}>
              חזרה ל־{recipe.servings} מנות
            </button>
          )}
          {recipe.ingredientGroups.map((g) => (
            <div key={g.id} className="ing-group">
              {g.title && <h3>{g.title}</h3>}
              <ul className="ingredients">
                {g.items.map((i) => {
                  const qty = formatQuantity(scaleQuantity(i.qty, recipe.servings, s));
                  return (
                    <li key={i.id} className={checked.has(i.id) ? 'done' : ''}>
                      <label>
                        <input type="checkbox" checked={checked.has(i.id)} onChange={() => toggleCheck(i.id)} />
                        <span>
                          {(qty || i.unit) && (
                            <b className="ing-qty">
                              {qty} {i.unit}
                            </b>
                          )}{' '}
                          {i.name}
                          {i.note && <span className="ing-note">, {i.note}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        {recipe.steps.length > 0 && (
          <section className="section">
            <h2>שלבים</h2>
            <ol className="steps">
              {recipe.steps.map((st, idx) => (
                <li key={st.id} className="step">
                  <span className="step-num" aria-hidden="true">
                    {idx + 1}
                  </span>
                  <div className="step-body">
                    <p>{st.text}</p>
                    {(st.timerMin != null || st.tempC != null) && (
                      <div className="badges">
                        {st.timerMin != null && (
                          <span className="badge">
                            <Icon name="clock" size={14} /> {formatDuration(st.timerMin)}
                          </span>
                        )}
                        {st.tempC != null && (
                          <span className="badge hot">
                            <Icon name="thermo" size={14} /> {st.tempC}°C
                          </span>
                        )}
                      </div>
                    )}
                    {stepHeat(st)}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {recipe.notes && (
          <section className="section">
            <h2>הערות</h2>
            <p className="notes">{recipe.notes}</p>
          </section>
        )}

        {recipe.tags.length > 0 && (
          <div className="tags">
            {recipe.tags.map((t) => (
              <Link key={t} to={`/recipes?tag=${encodeURIComponent(t)}`} className="chip muted">
                #{t}
              </Link>
            ))}
          </div>
        )}

        {recipe.cookLog.length > 0 && (
          <section className="section">
            <h2>יומן הכנות</h2>
            <ul className="cook-log">
              {[...recipe.cookLog].reverse().map((l) => (
                <li key={l.id}>
                  <div className="log-head">
                    <b>{l.date ? new Date(l.date).toLocaleDateString('he-IL') : ''}</b>
                    {l.rating ? <Stars value={l.rating} size={13} /> : null}
                  </div>
                  {l.result && <p>{l.result}</p>}
                  {l.nextTime && <p className="muted">בפעם הבאה: {l.nextTime}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="source">
          מקור: {SOURCE_LABELS[recipe.source.type]}
          {recipe.source.value &&
            (link ? (
              <>
                {' '}
                –{' '}
                <a href={link} target="_blank" rel="noopener noreferrer">
                  {link.replace(/^https?:\/\//, '').slice(0, 40)}
                </a>
              </>
            ) : (
              <> – {recipe.source.value}</>
            ))}
        </p>

        <button type="button" className="btn danger ghost full" onClick={onDelete}>
          <Icon name="trash" size={18} /> מחיקת המתכון
        </button>
      </article>
    </Page>
  );
}
