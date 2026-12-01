import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Loading, Page, RecipeCard } from '../components/ui';
import { useCategories, useRecipes } from '../db/hooks';
import { EQUIPMENT, UNCATEGORIZED } from '../lib/constants';
import { type SortKey, SORT_LABELS, allTags, filterRecipes, sortRecipes } from '../lib/search';
import type { EquipmentId } from '../lib/types';

const TIME_OPTIONS = [
  { value: '30', label: 'עד חצי שעה' },
  { value: '60', label: 'עד שעה' },
  { value: '120', label: 'עד שעתיים' },
  { value: '240', label: 'עד 4 שעות' },
];

export default function RecipeList() {
  const recipes = useRecipes();
  const categories = useCategories();
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(() => !!(params.get('tag') || params.get('eq') || params.get('max')));

  const q = params.get('q') ?? '';
  const cat = params.get('cat') ?? '';
  const tag = params.get('tag') ?? '';
  const eq = (params.get('eq') ?? '') as EquipmentId | '';
  const max = params.get('max') ?? '';
  const fav = params.get('fav') === '1';
  const sort = (params.get('sort') as SortKey) || 'name';

  const set = (key: string, value: string) => {
    const p = new URLSearchParams(params);
    if (value) p.set(key, value);
    else p.delete(key);
    setParams(p, { replace: true });
  };

  if (!recipes || !categories) return <Loading />;

  const catById = new Map(categories.map((c) => [c.id, c]));
  const results = sortRecipes(
    filterRecipes(recipes, {
      query: q,
      categoryId: cat,
      tag,
      equipment: eq,
      maxTotalMin: max ? Number(max) : null,
      favoritesOnly: fav,
    }),
    sort,
  );
  const activeFilters = !!(cat || tag || eq || max || fav);
  const title = cat ? (cat === UNCATEGORIZED ? 'ללא קטגוריה' : (catById.get(cat)?.name ?? 'מתכונים')) : fav ? 'מועדפים' : 'מתכונים';

  return (
    <Page title={title}>
      <div className="search-bar">
        <Icon name="search" size={20} />
        <input
          type="search"
          enterKeyHint="search"
          aria-label="חיפוש מתכונים"
          placeholder="חיפוש מתכון, מצרך או תגית…"
          value={q}
          onChange={(e) => set('q', e.target.value)}
        />
      </div>

      <div className="filter-row">
        <select aria-label="קטגוריה" value={cat} onChange={(e) => set('cat', e.target.value)}>
          <option value="">כל הקטגוריות</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
          <option value={UNCATEGORIZED}>ללא קטגוריה</option>
        </select>
        <select aria-label="מיון" value={sort} onChange={(e) => set('sort', e.target.value === 'name' ? '' : e.target.value)}>
          {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
            <option key={k} value={k}>
              מיון: {SORT_LABELS[k]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={`icon-btn bordered${showFilters ? ' active' : ''}`}
          aria-label="סינון נוסף"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((s) => !s)}
        >
          <Icon name="filter" size={18} />
        </button>
      </div>

      {showFilters && (
        <div className="filter-panel">
          <select aria-label="תגית" value={tag} onChange={(e) => set('tag', e.target.value)}>
            <option value="">כל התגיות</option>
            {allTags(recipes).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select aria-label="ציוד" value={eq} onChange={(e) => set('eq', e.target.value)}>
            <option value="">כל הציוד</option>
            {EQUIPMENT.map((e) => (
              <option key={e.id} value={e.id}>
                {e.icon} {e.label}
              </option>
            ))}
          </select>
          <select aria-label="זמן כולל" value={max} onChange={(e) => set('max', e.target.value)}>
            <option value="">כל זמן</option>
            {TIME_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={fav} onChange={(e) => set('fav', e.target.checked ? '1' : '')} />
            רק מועדפים
          </label>
        </div>
      )}

      <div className="results-head">
        <span aria-live="polite">{results.length} מתכונים</span>
        {(activeFilters || q) && (
          <button type="button" className="link-btn" onClick={() => setParams({}, { replace: true })}>
            ניקוי סינון
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <div className="empty">
          <p>לא נמצאו מתכונים.</p>
          <Link to="/new" className="btn primary">
            <Icon name="plus" size={18} /> מתכון חדש
          </Link>
        </div>
      ) : (
        <div className="card-list">
          {results.map((r) => (
            <RecipeCard key={r.id} recipe={r} category={r.categoryId ? catById.get(r.categoryId) : undefined} />
          ))}
        </div>
      )}
    </Page>
  );
}
