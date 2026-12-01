import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Loading, Page, toast } from '../components/ui';
import { useCategories, useRecipes, useSettings } from '../db/hooks';
import { addCategory, deleteCategory, exportAll, importAll, moveCategory, updateCategory, updateSettings } from '../db/repo';
import { type BackupFile, BackupError, backupFilename, parseBackup } from '../lib/backup';
import type { Category } from '../lib/types';

function CategoryRow({ cat, count, first, last }: { cat: Category; count: number; first: boolean; last: boolean }) {
  const [name, setName] = useState(cat.name);
  const [icon, setIcon] = useState(cat.icon);
  useEffect(() => setName(cat.name), [cat.name]);
  useEffect(() => setIcon(cat.icon), [cat.icon]);

  const commit = () => {
    const n = name.trim();
    if (!n) return setName(cat.name);
    if (n !== cat.name || icon !== cat.icon) updateCategory(cat.id, { name: n, icon: icon.trim() || '🍽️' });
  };
  const onDelete = async () => {
    const msg = count ? `למחוק את "${cat.name}"? ${count} מתכונים יישארו ללא קטגוריה.` : `למחוק את "${cat.name}"?`;
    if (!window.confirm(msg)) return;
    await deleteCategory(cat.id);
    toast('הקטגוריה נמחקה');
  };

  return (
    <li className="cat-row">
      <input className="cat-icon" aria-label={`אייקון ל${cat.name}`} value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} onBlur={commit} />
      <input className="cat-name" aria-label={`שם הקטגוריה ${cat.name}`} value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} />
      <span className="cat-count">{count}</span>
      <button type="button" className="icon-btn small" aria-label={`הזזת ${cat.name} למעלה`} disabled={first} onClick={() => moveCategory(cat.id, -1)}>
        <Icon name="up" size={16} />
      </button>
      <button type="button" className="icon-btn small" aria-label={`הזזת ${cat.name} למטה`} disabled={last} onClick={() => moveCategory(cat.id, 1)}>
        <Icon name="down" size={16} />
      </button>
      <button type="button" className="icon-btn small danger" aria-label={`מחיקת ${cat.name}`} onClick={onDelete}>
        <Icon name="trash" size={16} />
      </button>
    </li>
  );
}

function KeywordEditor({ cat }: { cat: Category }) {
  const [kw, setKw] = useState('');
  const add = () => {
    const words = kw.split(/[,،]/).map((w) => w.trim()).filter((w) => w && !cat.keywords.includes(w));
    if (words.length) updateCategory(cat.id, { keywords: [...cat.keywords, ...words] });
    setKw('');
  };
  return (
    <details className="kw-cat">
      <summary>
        <span aria-hidden="true">{cat.icon}</span> {cat.name}
        <span className="muted">{cat.keywords.length} מילים</span>
      </summary>
      <div className="chips">
        {cat.keywords.map((k) => (
          <span key={k} className="chip">
            {k}
            <button
              type="button"
              aria-label={`הסרת מילת המפתח ${k}`}
              onClick={() => updateCategory(cat.id, { keywords: cat.keywords.filter((x) => x !== k) })}
            >
              <Icon name="x" size={14} />
            </button>
          </span>
        ))}
      </div>
      <div className="add-row">
        <input
          aria-label={`מילת מפתח חדשה ל${cat.name}`}
          placeholder="מילת מפתח חדשה"
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button type="button" className="btn small" aria-label={`הוספת מילת מפתח ל${cat.name}`} onClick={add}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    </details>
  );
}

export default function Settings() {
  const categories = useCategories();
  const recipes = useRecipes();
  const settings = useSettings();
  const [newCat, setNewCat] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (pending && !d.open) d.showModal();
    if (!pending && d.open) d.close();
  }, [pending]);

  if (!categories || !recipes || !settings) return <Loading />;

  const counts = new Map<string, number>();
  for (const r of recipes) if (r.categoryId) counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1);

  const onAddCategory = async () => {
    const n = newCat.trim();
    if (!n) return;
    if (categories.some((c) => c.name === n)) return toast('כבר יש קטגוריה בשם הזה');
    await addCategory(n);
    setNewCat('');
  };

  const onAddUnit = async () => {
    const u = newUnit.trim();
    if (!u || settings.units.includes(u)) return setNewUnit('');
    await updateSettings({ units: [...settings.units, u] });
    setNewUnit('');
  };

  const buildBackup = async () => {
    const json = JSON.stringify(await exportAll(), null, 2);
    return new File([json], backupFilename(), { type: 'application/json' });
  };

  const onExport = async () => {
    const file = await buildBackup();
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    await updateSettings({ lastBackupAt: Date.now() });
    toast('קובץ הגיבוי נשמר');
  };

  const canShareFiles = typeof navigator.canShare === 'function';
  const onShare = async () => {
    const file = await buildBackup();
    if (!navigator.canShare?.({ files: [file] })) return onExport();
    try {
      await navigator.share({ files: [file], title: 'גיבוי ספר המתכונים' });
      await updateSettings({ lastBackupAt: Date.now() });
    } catch {
      /* user cancelled */
    }
  };

  const onFile = async (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!f) return;
    try {
      setPending(parseBackup(await f.text()));
    } catch (e) {
      toast(e instanceof BackupError ? e.message : 'לא הצלחתי לקרוא את הקובץ');
    }
  };

  const doImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    if (mode === 'replace' && !window.confirm('כל המתכונים והקטגוריות הנוכחיים יוחלפו בתוכן הגיבוי. להמשיך?')) return;
    const res = await importAll(pending, mode);
    setPending(null);
    toast(mode === 'replace' ? `שוחזרו ${res.added} מתכונים` : `נוספו ${res.added}, עודכנו ${res.updated}, ללא שינוי ${res.skipped}`);
  };

  return (
    <Page title="הגדרות">
      <section className="section card">
        <h2>גיבוי ושחזור</h2>
        <p className="muted small">
          הנתונים נשמרים רק במכשיר הזה. כדאי לגבות מדי פעם לקובץ (ולשמור אותו בדרייב או לשלוח לעצמכם).
          {settings.lastBackupAt
            ? ` גיבוי אחרון: ${new Date(settings.lastBackupAt).toLocaleDateString('he-IL')}.`
            : ' עוד לא בוצע גיבוי.'}
        </p>
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={onExport}>
            <Icon name="download" size={18} /> ייצוא גיבוי
          </button>
          {canShareFiles && (
            <button type="button" className="btn" onClick={onShare}>
              <Icon name="share" size={18} /> שיתוף
            </button>
          )}
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={18} /> ייבוא גיבוי
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="import-file"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
        {persisted === false && (
          <p className="muted small">
            ⚠️ הדפדפן עלול למחוק נתונים כשחסר מקום. התקנת האפליקציה למסך הבית מקטינה את הסיכון.
          </p>
        )}
      </section>

      <section className="section card">
        <h2>קטגוריות</h2>
        <ul className="cat-list">
          {categories.map((c, i) => (
            <CategoryRow key={c.id} cat={c} count={counts.get(c.id) ?? 0} first={i === 0} last={i === categories.length - 1} />
          ))}
        </ul>
        <div className="add-row">
          <input
            aria-label="קטגוריה חדשה"
            placeholder="קטגוריה חדשה"
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onAddCategory()}
          />
          <button type="button" className="btn small" onClick={onAddCategory}>
            <Icon name="plus" size={16} /> הוספה
          </button>
        </div>
      </section>

      <section className="section card">
        <h2>סיווג אוטומטי</h2>
        <p className="muted small">
          כשיוצרים או מייבאים מתכון, האפליקציה מציעה קטגוריה לפי מילות המפתח שמופיעות בשם, בתגיות, בציוד ובמצרכים. גם שם הקטגוריה עצמו נחשב מילת מפתח.
        </p>
        {categories.map((c) => (
          <KeywordEditor key={c.id} cat={c} />
        ))}
      </section>

      <section className="section card">
        <h2>יחידות מידה</h2>
        <p className="muted small">היחידות שמוצעות בשדה "יחידה" כשמוסיפים מצרך.</p>
        <div className="chips">
          {settings.units.map((u) => (
            <span key={u} className="chip">
              {u}
              <button type="button" aria-label={`הסרת היחידה ${u}`} onClick={() => updateSettings({ units: settings.units.filter((x) => x !== u) })}>
                <Icon name="x" size={14} />
              </button>
            </span>
          ))}
        </div>
        <div className="add-row">
          <input
            aria-label="יחידה חדשה"
            placeholder="יחידה חדשה"
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onAddUnit()}
          />
          <button type="button" className="btn small" onClick={onAddUnit}>
            <Icon name="plus" size={16} /> הוספה
          </button>
        </div>
      </section>

      <p className="muted small center">ספר המתכונים · גרסה {__APP_VERSION__}</p>

      <dialog ref={dialogRef} className="dialog" onClose={() => setPending(null)}>
        {pending && (
          <>
            <h2>ייבוא גיבוי</h2>
            <p>
              בקובץ {pending.recipes.length} מתכונים ו־{pending.categories.length} קטגוריות
              {pending.exportedAt && ` (מ־${new Date(pending.exportedAt).toLocaleDateString('he-IL')})`}.
            </p>
            <p className="muted small">
              <b>מיזוג</b> מוסיף מתכונים חדשים ומעדכן מתכונים קיימים אם הגרסה בגיבוי חדשה יותר. <b>החלפה</b> מוחקת את כל מה שיש עכשיו ומשחזרת את הגיבוי.
            </p>
            <div className="btn-row">
              <button type="button" className="btn primary" onClick={() => doImport('merge')}>
                מיזוג
              </button>
              <button type="button" className="btn danger" onClick={() => doImport('replace')}>
                החלפת הכל
              </button>
              <button type="button" className="btn ghost" onClick={() => setPending(null)}>
                ביטול
              </button>
            </div>
          </>
        )}
      </dialog>
    </Page>
  );
}
