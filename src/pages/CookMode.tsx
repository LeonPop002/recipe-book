import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BurnerDisplay } from '../components/Burners';
import { ProfileSummary } from '../components/Grill';
import { Icon } from '../components/Icon';
import { Stars } from '../components/Inputs';
import { TimerTray } from '../components/Timers';
import { Loading, toast } from '../components/ui';
import { useGrills, useProfiles, useRecipe } from '../db/hooks';
import { addCookLog } from '../db/repo';
import { notificationsState } from '../lib/alerts';
import { formatQuantity, scaleQuantity } from '../lib/quantity';
import { formatDuration } from '../lib/time';
import { formatClock, remainingMs } from '../lib/timers';
import { timerStore, useNow, useTimers } from '../lib/timerStore';
import type { Recipe, Step } from '../lib/types';
import { useWakeLock } from '../lib/useWakeLock';

const posKey = (id: string) => `cook-pos:${id}`;
const today = () => new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd, local time

type Screen = { kind: 'ingredients' } | { kind: 'step'; step: Step; n: number } | { kind: 'finish' };

function screensOf(r: Recipe): Screen[] {
  return [
    ...(r.ingredientGroups.some((g) => g.items.length) ? [{ kind: 'ingredients' } as const] : []),
    ...r.steps.map((step, i) => ({ kind: 'step', step, n: i + 1 }) as const),
    { kind: 'finish' },
  ];
}

/** Swipe left/right to move between screens. RTL: the next screen comes from the left, so a swipe to the right goes forward. */
function useSwipe(onNext: () => void, onPrev: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx > 0) onNext();
      else onPrev();
    },
    onPointerCancel: () => {
      start.current = null;
    },
  };
}

function StepTimer({ recipe, step, n }: { recipe: Recipe; step: Step; n: number }) {
  const timers = useTimers();
  const now = useNow();
  if (step.timerMin == null || step.timerMin <= 0) return null;
  const running = timers.find((t) => t.recipeId === recipe.id && t.stepId === step.id);
  if (running) {
    return (
      <p className="cook-timer-state">
        <Icon name="clock" size={20} /> {running.state === 'done' ? 'הטיימר של השלב הסתיים' : `טיימר: ${formatClock(remainingMs(running, now))}`}
      </p>
    );
  }
  return (
    <button
      type="button"
      className="btn primary cook-timer-btn"
      onClick={() => timerStore.start({ recipeId: recipe.id, stepId: step.id, label: `${recipe.name} – שלב ${n}`, minutes: step.timerMin! })}
    >
      <Icon name="clock" size={22} /> הפעלת טיימר {formatDuration(step.timerMin)}
    </button>
  );
}

function FinishForm({ recipe }: { recipe: Recipe }) {
  const navigate = useNavigate();
  const [date, setDate] = useState(today);
  const [rating, setRating] = useState(0);
  const [result, setResult] = useState('');
  const [nextTime, setNextTime] = useState('');

  const finish = () => {
    localStorage.removeItem(posKey(recipe.id));
    navigate(`/recipe/${recipe.id}`, { replace: true });
  };
  const onSave = async () => {
    await addCookLog(recipe.id, { date, rating: rating || null, result: result.trim(), nextTime: nextTime.trim() });
    toast('נשמר ביומן ההכנות');
    finish();
  };

  return (
    <div className="cook-finish">
      <h2>בתיאבון! 🎉</h2>
      <p className="muted">רושמים איך יצא, כדי לזכור בפעם הבאה.</p>
      <label className="field">
        <span className="field-label">תאריך</span>
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="field">
        <span className="field-label">איך יצא?</span>
        <Stars value={rating} onChange={setRating} size={30} />
      </div>
      <label className="field">
        <span className="field-label">הערות על התוצאה</span>
        <textarea rows={3} value={result} placeholder="למשל: יצא עסיסי, הקרום מעולה" onChange={(e) => setResult(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">מה לשנות בפעם הבאה</span>
        <textarea rows={2} value={nextTime} placeholder="למשל: לעטוף שעה מוקדם יותר" onChange={(e) => setNextTime(e.target.value)} />
      </label>
      <button type="button" className="btn primary full" onClick={onSave}>
        <Icon name="check" size={18} /> שמירה ביומן
      </button>
      <button type="button" className="btn ghost full" onClick={finish}>
        סיום בלי לרשום
      </button>
    </div>
  );
}

/** Cook mode: one screen per step, big text, timers, the step's heat, and the screen stays on. */
export default function CookMode() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const recipe = useRecipe(id);
  const profiles = useProfiles();
  const grills = useGrills();
  const timers = useTimers();
  const wake = useWakeLock(!!recipe);
  const [index, setIndex] = useState(() => Number(localStorage.getItem(posKey(id ?? ''))) || 0);

  const screens = recipe ? screensOf(recipe) : [];
  const last = screens.length - 1;
  const at = Math.min(Math.max(0, index), Math.max(0, last));
  const go = (i: number) => setIndex(Math.min(Math.max(0, i), last));
  const swipe = useSwipe(
    () => go(at + 1),
    () => go(at - 1),
  );

  useEffect(() => {
    if (id && recipe) localStorage.setItem(posKey(id), String(at));
  }, [id, recipe, at]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') setIndex((i) => Math.min(i + 1, last));
      if (e.key === 'ArrowRight') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  if (recipe === undefined || !profiles || !grills) return <Loading />;
  if (recipe === null) {
    return (
      <div className="empty">
        <p>המתכון לא נמצא.</p>
        <Link to="/recipes" className="btn">
          לרשימת המתכונים
        </Link>
      </div>
    );
  }

  const servings = Number(params.get('s')) || recipe.servings;
  const screen = screens[at];
  const stepCount = recipe.steps.length;
  const heat = (st: Step) => {
    const p = st.grillProfileId ? profiles.find((x) => x.id === st.grillProfileId) : undefined;
    if (p) return <ProfileSummary profile={p} grill={grills.find((g) => g.id === p.grillId)} size="lg" />;
    return st.burners ? <BurnerDisplay burners={st.burners} size="lg" /> : null;
  };

  return (
    <div className="cook">
      <header className="cook-top">
        <button type="button" className="icon-btn" aria-label="יציאה ממצב בישול" onClick={() => navigate(`/recipe/${recipe.id}`, { replace: true })}>
          <Icon name="x" />
        </button>
        <span className="cook-title">{recipe.name}</span>
        <span className={`wake wake-${wake}`} data-testid="wake-lock" title={wake === 'on' ? 'המסך יישאר דלוק' : 'המסך עלול לכבות'}>
          {wake === 'on' ? '☀️ המסך דלוק' : wake === 'unsupported' ? '' : '🌙 המסך עלול לכבות'}
        </span>
      </header>

      <TimerTray timers={timers} />
      {timers.length > 0 && notificationsState() === 'denied' && (
        <p className="muted small cook-hint">ההתראות חסומות, אז כשהאפליקציה ברקע הטיימר לא יקפיץ הודעה. כדאי להשאיר את המסך פתוח.</p>
      )}

      <div className="cook-progress" aria-hidden="true">
        {screens.map((_, i) => (
          <span key={i} className={i === at ? 'on' : i < at ? 'past' : ''} />
        ))}
      </div>

      <main className="cook-body" {...swipe}>
        {screen.kind === 'ingredients' && (
          <section>
            <p className="cook-step-label">לפני שמתחילים</p>
            <h2 className="cook-heading">מצרכים ({servings} מנות)</h2>
            {recipe.ingredientGroups.map((g) => (
              <div key={g.id} className="ing-group">
                {g.title && <h3>{g.title}</h3>}
                <ul className="cook-ingredients">
                  {g.items.map((i) => {
                    const qty = formatQuantity(scaleQuantity(i.qty, recipe.servings, servings));
                    return (
                      <li key={i.id}>
                        {(qty || i.unit) && (
                          <b>
                            {qty} {i.unit}
                          </b>
                        )}{' '}
                        {i.name}
                        {i.note && <span className="muted">, {i.note}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        )}

        {screen.kind === 'step' && (
          <section aria-label={`שלב ${screen.n}`}>
            <p className="cook-step-label">
              שלב {screen.n} מתוך {stepCount}
            </p>
            <p className="cook-step-text">{screen.step.text}</p>
            {screen.step.tempC != null && (
              <p className="cook-temp">
                <Icon name="thermo" size={24} /> {screen.step.tempC}°C
              </p>
            )}
            {heat(screen.step)}
            <StepTimer recipe={recipe} step={screen.step} n={screen.n} />
          </section>
        )}

        {screen.kind === 'finish' && <FinishForm recipe={recipe} />}
      </main>

      <footer className="cook-nav">
        <button type="button" className="btn" disabled={at === 0} onClick={() => go(at - 1)}>
          <Icon name="back" size={18} /> הקודם
        </button>
        {at < last && (
          <button type="button" className="btn primary" onClick={() => go(at + 1)}>
            {at === last - 1 ? 'סיום' : 'הבא'} <Icon name="back" size={18} className="flip" />
          </button>
        )}
      </footer>
    </div>
  );
}
