import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { equipmentLabel } from '../lib/constants';
import { formatDurationShort, totalMinutes } from '../lib/time';
import type { Category, Recipe } from '../lib/types';
import { Icon } from './Icon';
import { Stars } from './Inputs';

/* ---------- Page shell ---------- */

export function Page({ title, back, actions, children }: { title: string; back?: boolean; actions?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <>
      <header className="topbar">
        {back && (
          <button
            type="button"
            className="icon-btn"
            aria-label="חזרה"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          >
            <Icon name="back" />
          </button>
        )}
        {title ? <h1>{title}</h1> : <span className="spacer" />}
        <div className="topbar-actions">{actions}</div>
      </header>
      <main className="content">{children}</main>
    </>
  );
}

export function Loading() {
  return <div className="loading" aria-busy="true">טוען…</div>;
}

/* ---------- Recipe card ---------- */

export function RecipeCard({ recipe, category, compact }: { recipe: Recipe; category?: Category; compact?: boolean }) {
  const total = totalMinutes(recipe);
  return (
    <Link to={`/recipe/${recipe.id}`} className={`recipe-card${compact ? ' compact' : ''}`}>
      <div className="card-thumb" aria-hidden="true">
        {recipe.image ? <img src={recipe.image} alt="" /> : <span>{category?.icon ?? '🍽️'}</span>}
      </div>
      <div className="card-body">
        <div className="card-title">
          <span className="card-name">{recipe.name}</span>
          {recipe.favorite && <Icon name="heart" size={16} filled className="fav-icon" />}
        </div>
        <div className="card-meta">
          {category && !compact && <span>{category.name}</span>}
          {total != null && (
            <span>
              <Icon name="clock" size={14} /> {formatDurationShort(total)}
            </span>
          )}
          {recipe.tempC != null && (
            <span>
              <Icon name="thermo" size={14} /> {recipe.tempC}°
            </span>
          )}
          {!compact && recipe.equipment.length > 0 && <span>{recipe.equipment.map(equipmentLabel).join(' · ')}</span>}
        </div>
        <Stars value={recipe.rating} size={13} />
      </div>
    </Link>
  );
}

/* ---------- Toasts ---------- */

let toastMsg: { id: number; text: string } | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string) {
  toastMsg = { id: Date.now(), text };
  listeners.forEach((l) => l());
  clearTimeout(timer);
  timer = setTimeout(() => {
    toastMsg = null;
    listeners.forEach((l) => l());
  }, 2800);
}

export function Toaster() {
  const msg = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toastMsg,
  );
  return (
    <div className="toast-area" role="status" aria-live="polite">
      {msg && (
        <div className="toast" key={msg.id}>
          {msg.text}
        </div>
      )}
    </div>
  );
}

/* ---------- PWA update banner ---------- */

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();
  useEffect(() => {
    if (!offlineReady) return;
    toast('האפליקציה מוכנה לעבודה גם בלי אינטרנט');
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);
  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="alert">
      <span>יש גרסה חדשה של האפליקציה</span>
      <button type="button" className="btn small primary" onClick={() => updateServiceWorker(true)}>
        רענון
      </button>
      <button type="button" className="btn small ghost" onClick={() => setNeedRefresh(false)}>
        אחר כך
      </button>
    </div>
  );
}
