import { Link, useSearchParams } from 'react-router-dom';
import { diffText, ProfileCard, ProfileSummary } from '../components/Grill';
import { Icon } from '../components/Icon';
import { Loading, Page } from '../components/ui';
import { useGrills, useProfiles } from '../db/hooks';
import { closestProfiles } from '../lib/grill';

/** Grill profiles: "which setting for X°C?", the profiles of each grill, and the grills themselves. */
export default function GrillProfiles() {
  const grills = useGrills();
  const profiles = useProfiles();
  // In the URL, so the answer is still there after opening a profile and going back.
  const [params, setParams] = useSearchParams();
  const t = params.get('t') ?? '';
  const grillFilter = params.get('g');

  if (!grills || !profiles) return <Loading />;

  const target = t.trim() === '' ? null : Number(t);
  const matches = target != null && Number.isFinite(target) ? closestProfiles(profiles, target, grillFilter) : [];
  const best = matches[0];
  const grillById = new Map(grills.map((g) => [g.id, g]));
  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  return (
    <Page
      title="פרופילי גריל"
      actions={
        <Link to="/grill/new" className="icon-btn" aria-label="פרופיל חדש">
          <Icon name="plus" />
        </Link>
      }
    >
      <section className="card temp-finder">
        <h2>איזה מצב לטמפרטורה?</h2>
        <label className="field num-field">
          <span className="field-label">טמפרטורה רצויה</span>
          <span className="input-wrap">
            <input
              type="number"
              inputMode="numeric"
              enterKeyHint="search"
              placeholder="למשל 180"
              value={t}
              onChange={(e) => setParam('t', e.target.value)}
            />
            <span className="suffix">°C</span>
          </span>
        </label>
        {grills.length > 1 && (
          <div className="chips" role="radiogroup" aria-label="גריל">
            {[{ id: '', name: 'כל הגרילים' }, ...grills].map((g) => (
              <button
                type="button"
                key={g.id}
                role="radio"
                aria-checked={(grillFilter ?? '') === g.id}
                className={`chip-toggle${(grillFilter ?? '') === g.id ? ' on' : ''}`}
                onClick={() => setParam('g', g.id || null)}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}
        {target != null && (
          <div className="finder-result" role="status" aria-live="polite">
            {best ? (
              <>
                <p className="finder-diff">
                  הכי קרוב: <b>{diffText(best.diff)}</b>
                </p>
                <ProfileSummary profile={best.profile} grill={grillById.get(best.profile.grillId)} size="lg" showGrill={grills.length > 1} />
                {matches.length > 1 && (
                  <ul className="finder-more">
                    {matches.slice(1, 3).map((m) => (
                      <li key={m.profile.id}>
                        <Link to={`/grill/${m.profile.id}`}>{m.profile.name}</Link>{' '}
                        <span className="muted">
                          {m.profile.tempC}°C ({diffText(m.diff)})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="muted">אין עדיין פרופילים עם טמפרטורה שנמדדה.</p>
            )}
          </div>
        )}
      </section>

      {grills.map((g) => {
        const list = profiles.filter((p) => p.grillId === g.id);
        return (
          <section className="section" key={g.id}>
            <div className="section-head">
              <h2>{grills.length > 1 ? g.name : 'הפרופילים שלי'}</h2>
              <Link to={`/grill/new?grill=${encodeURIComponent(g.id)}`}>+ פרופיל</Link>
            </div>
            {list.length ? (
              <div className="profile-list">
                {list.map((p) => (
                  <ProfileCard key={p.id} profile={p} grill={g} />
                ))}
              </div>
            ) : (
              <p className="muted small">עוד אין פרופילים לגריל הזה.</p>
            )}
          </section>
        );
      })}

      <section className="section card">
        <h2>הגרילים שלי</h2>
        <ul className="grill-list">
          {grills.map((g) => (
            <li key={g.id}>
              <Link to={`/grills/${g.id}`} className="grill-row">
                <span className="grill-name">{g.name}</span>
                <span className="muted small">{g.burnerNames.length} מבערים</span>
                <Icon name="edit" size={16} />
              </Link>
            </li>
          ))}
        </ul>
        <Link to="/grills/new" className="btn small">
          <Icon name="plus" size={16} /> גריל נוסף
        </Link>
      </section>
    </Page>
  );
}
