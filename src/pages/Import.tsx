import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Loading, Page, toast } from '../components/ui';
import { useCategories, useProfiles, useSettings } from '../db/hooks';
import { buildAiPrompt, IMPORT_TEMPLATE, type ParseResult, parseRecipeText } from '../lib/parser';
import type { SourceType } from '../lib/types';

const TEXT_KEY = 'import-text';
/** Text shared into the app from another app (PWA share target), stored by main.tsx. */
export const SHARED_KEY = 'shared-text';

export type ImportState = Pick<ParseResult, 'warnings' | 'autoCategory'> & { draft: ParseResult['recipe'] };

const SOURCES: { id: SourceType; label: string }[] = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'claude', label: 'Claude' },
  { id: 'other', label: 'אחר' },
];

export default function Import() {
  const categories = useCategories();
  const settings = useSettings();
  const profiles = useProfiles();
  const navigate = useNavigate();
  const [text, setText] = useState(() => {
    const shared = sessionStorage.getItem(SHARED_KEY);
    if (shared) {
      sessionStorage.removeItem(SHARED_KEY);
      return shared;
    }
    return sessionStorage.getItem(TEXT_KEY) ?? '';
  });
  const [source, setSource] = useState<SourceType>(() => (/chat\s*gpt/i.test(text) ? 'chatgpt' : /claude/i.test(text) ? 'claude' : 'other'));

  useEffect(() => {
    sessionStorage.setItem(TEXT_KEY, text);
  }, [text]);

  if (!categories || !settings || !profiles) return <Loading />;

  const canReadClipboard = typeof navigator.clipboard?.readText === 'function';
  const onPaste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setText(t);
      else toast('הלוח ריק');
    } catch {
      toast('אין גישה ללוח – אפשר להדביק ידנית בתיבה');
    }
  };

  const onCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(buildAiPrompt(profiles));
      toast('ההנחיה הועתקה – הדביקו אותה בצ׳אט');
    } catch {
      toast('לא הצלחתי להעתיק');
    }
  };

  const onParse = () => {
    if (!text.trim()) return toast('צריך להדביק טקסט של מתכון');
    const res = parseRecipeText(text, { categories, units: settings.units, defaultSource: source, profiles });
    const state: ImportState = { draft: res.recipe, warnings: res.warnings, autoCategory: res.autoCategory };
    sessionStorage.removeItem(TEXT_KEY);
    navigate('/new', { state });
  };

  return (
    <Page title="ייבוא מצ׳אט">
      <p className="muted small">
        מדביקים מתכון שקיבלתם מ־ChatGPT, Claude או מכל מקום אחר. הוא יפוענח לטופס, ותוכלו לבדוק ולתקן לפני השמירה.
      </p>

      <label className="field">
        <span className="field-label">טקסט המתכון</span>
        <textarea
          className="import-text"
          rows={12}
          value={text}
          placeholder="מדביקים כאן את המתכון…"
          onChange={(e) => setText(e.target.value)}
        />
      </label>

      <div className="btn-row">
        {canReadClipboard && (
          <button type="button" className="btn small" onClick={onPaste}>
            <Icon name="clipboard" size={16} /> הדבקה מהלוח
          </button>
        )}
        {text && (
          <button type="button" className="btn small ghost" onClick={() => setText('')}>
            ניקוי
          </button>
        )}
      </div>

      <div className="field" style={{ marginTop: 16 }}>
        <span className="field-label">מקור</span>
        <div className="chips" role="radiogroup" aria-label="מקור">
          {SOURCES.map((s) => (
            <button
              type="button"
              key={s.id}
              role="radio"
              aria-checked={source === s.id}
              className={`chip-toggle${source === s.id ? ' on' : ''}`}
              onClick={() => setSource(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <button type="button" className="btn primary full" onClick={onParse} style={{ marginTop: 8 }}>
        <Icon name="sparkle" size={18} /> פענוח ובדיקה
      </button>

      <section className="section card">
        <h2>איך לבקש מתכון מה־AI</h2>
        <p className="muted small">
          מעתיקים את ההנחיה, מדביקים אותה בצ׳אט אחרי הבקשה ("תן לי מתכון לבריסקט"), ומקבלים מתכון בפורמט שהאפליקציה מבינה במלואו, כולל טיימרים, טמפרטורות ומבערים. ההנחיה כוללת גם את פרופילי הגריל שלכם, כדי שה־AI יקשר אליהם שלבים מתאימים. גם טקסט חופשי עובד, רק פחות מדויק.
        </p>
        <button type="button" className="btn small" onClick={onCopyPrompt}>
          <Icon name="copy" size={16} /> העתקת ההנחיה
        </button>
        <details className="format-details">
          <summary>הצגת הפורמט</summary>
          <pre dir="rtl">{IMPORT_TEMPLATE}</pre>
        </details>
        <p className="muted small">
          באנדרואיד, אחרי שמתקינים את האפליקציה, אפשר גם לשתף טקסט ישירות מאפליקציית הצ׳אט ל"מתכונים".
        </p>
      </section>
    </Page>
  );
}
