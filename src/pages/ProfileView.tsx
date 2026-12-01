import { Link, useNavigate, useParams } from 'react-router-dom';
import { BurnerDisplay } from '../components/Burners';
import { Icon } from '../components/Icon';
import { Loading, Page, RecipeCard, toast } from '../components/ui';
import { useCategories, useGrills, useProfile, useRecipes } from '../db/hooks';
import { deleteProfile } from '../db/repo';
import { LID_LABELS, THERMO_LABELS } from '../lib/constants';
import { recipesUsingProfile, zoneText } from '../lib/grill';

export default function ProfileView() {
  const { id } = useParams();
  const profile = useProfile(id);
  const grills = useGrills();
  const recipes = useRecipes();
  const categories = useCategories();
  const navigate = useNavigate();

  if (profile === undefined || !grills || !recipes || !categories) return <Loading />;
  if (profile === null) {
    return (
      <Page title="לא נמצא" back>
        <div className="empty">
          <p>הפרופיל לא נמצא.</p>
          <Link to="/grill" className="btn">לפרופילי הגריל</Link>
        </div>
      </Page>
    );
  }

  const grill = grills.find((g) => g.id === profile.grillId);
  const used = recipesUsingProfile(recipes, profile.id);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const onDelete = async () => {
    const msg = used.length
      ? `למחוק את "${profile.name}"? ${used.length} מתכונים משתמשים בו. מצב המבערים יישמר בהם כמו שהוא.`
      : `למחוק את "${profile.name}"?`;
    if (!window.confirm(msg)) return;
    await deleteProfile(profile.id);
    toast('הפרופיל נמחק');
    navigate('/grill', { replace: true });
  };

  return (
    <Page
      title=""
      back
      actions={
        <Link to={`/grill/${profile.id}/edit`} className="icon-btn" aria-label="עריכה">
          <Icon name="edit" />
        </Link>
      }
    >
      <article className="profile-view">
        <h1 className="recipe-title">{profile.name}</h1>
        {grill && <span className="chip muted">🔥 {grill.name}</span>}

        <section className="section card">
          <h2>מצב מבערים</h2>
          <BurnerDisplay burners={profile.burners} names={grill?.burnerNames} size="lg" />
        </section>

        <div className="facts">
          <div className="fact">
            <Icon name="thermo" size={18} />
            <span className="fact-value">{profile.tempC != null ? `${profile.tempC}°C` : '—'}</span>
            <span className="fact-label">{profile.tempC != null ? `לפי ${THERMO_LABELS[profile.measuredAt]}` : 'לא נמדד'}</span>
          </div>
          <div className="fact">
            <Icon name="flame" size={18} />
            <span className="fact-value">{zoneText(profile, grill?.burnerNames)}</span>
            <span className="fact-label">אזור בישול</span>
          </div>
          <div className="fact">
            <span aria-hidden="true">{profile.lid === 'closed' ? '🔒' : '🔓'}</span>
            <span className="fact-value">{LID_LABELS[profile.lid]}</span>
            <span className="fact-label">מכסה</span>
          </div>
        </div>

        {profile.notes && (
          <section className="section">
            <h2>הערות</h2>
            <p className="notes">{profile.notes}</p>
          </section>
        )}

        <section className="section">
          <h2>מתכונים עם הפרופיל</h2>
          {used.length ? (
            <div className="card-list">
              {used.map((r) => (
                <RecipeCard key={r.id} recipe={r} category={r.categoryId ? catById.get(r.categoryId) : undefined} />
              ))}
            </div>
          ) : (
            <p className="muted small">עוד אף מתכון לא מקושר לפרופיל הזה. מקשרים בעריכת מתכון, לכל המתכון או לשלב מסוים.</p>
          )}
        </section>

        <button type="button" className="btn danger ghost full" onClick={onDelete}>
          <Icon name="trash" size={18} /> מחיקת הפרופיל
        </button>
      </article>
    </Page>
  );
}
