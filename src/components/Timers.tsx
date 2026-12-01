import { Link, useLocation } from 'react-router-dom';
import { type CookTimer, formatClock, progress, remainingMs } from '../lib/timers';
import { timerStore, useNow, useTimers } from '../lib/timerStore';
import { Icon } from './Icon';

function TimerRow({ t, now }: { t: CookTimer; now: number }) {
  const done = t.state === 'done';
  return (
    <li className={`timer timer-${t.state}`} aria-label={`טיימר ${t.label}`}>
      <div className="timer-main">
        <span className="timer-label">{t.label}</span>
        <span className="timer-clock" role="timer" aria-live={done ? 'assertive' : 'off'}>
          {done ? '⏰ הסתיים!' : formatClock(remainingMs(t, now))}
        </span>
      </div>
      <div className="timer-bar" aria-hidden="true">
        <span style={{ width: `${progress(t, now) * 100}%` }} />
      </div>
      <div className="timer-actions">
        {done ? (
          <button type="button" className="btn small primary" onClick={() => timerStore.remove(t.id)}>
            עצירה
          </button>
        ) : t.state === 'running' ? (
          <button type="button" className="btn small" onClick={() => timerStore.pause(t.id)}>
            השהיה
          </button>
        ) : (
          <button type="button" className="btn small" onClick={() => timerStore.resume(t.id)}>
            המשך
          </button>
        )}
        <button type="button" className="btn small ghost" onClick={() => timerStore.addMinutes(t.id, 1)}>
          +1 דק'
        </button>
        {!done && (
          <button type="button" className="icon-btn small" aria-label={`ביטול הטיימר ${t.label}`} onClick={() => timerStore.remove(t.id)}>
            <Icon name="x" size={16} />
          </button>
        )}
      </div>
    </li>
  );
}

/** All timers, with pause / +1 min / cancel. Shown in cook mode. */
export function TimerTray({ timers }: { timers: CookTimer[] }) {
  const now = useNow();
  if (!timers.length) return null;
  // Finished first, then the one ending soonest.
  const sorted = [...timers].sort((a, b) => (a.state === 'done' ? -1 : 0) - (b.state === 'done' ? -1 : 0) || remainingMs(a, now) - remainingMs(b, now));
  return (
    <ul className="timer-tray" aria-label="טיימרים">
      {sorted.map((t) => (
        <TimerRow key={t.id} t={t} now={now} />
      ))}
    </ul>
  );
}

/** Outside cook mode: a small bar above the menu with the nearest timer, linking back to cook mode. */
export function TimerDock() {
  const timers = useTimers();
  const now = useNow();
  const { pathname } = useLocation();
  // Same screens as the bottom menu: edit forms have their own bar at the bottom, cook mode shows the timers itself.
  if (!timers.length || /\/(new|edit|cook)$/.test(pathname) || pathname.startsWith('/grills/')) return null;
  const done = timers.find((t) => t.state === 'done');
  const next = done ?? [...timers].sort((a, b) => remainingMs(a, now) - remainingMs(b, now))[0];
  return (
    <div className={`timer-dock${done ? ' ringing' : ''}`} role="status">
      <Link to={`/recipe/${next.recipeId}/cook`} className="timer-dock-link">
        <span aria-hidden="true">{done ? '⏰' : '⏱️'}</span>
        <span className="timer-dock-label">{next.label}</span>
        <b>{done ? 'הסתיים!' : formatClock(remainingMs(next, now))}</b>
        {timers.length > 1 && <span className="muted small">+{timers.length - 1}</span>}
      </Link>
      {done && (
        <button type="button" className="btn small primary" onClick={() => timerStore.remove(done.id)}>
          עצירה
        </button>
      )}
    </div>
  );
}
