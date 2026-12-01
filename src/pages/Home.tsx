import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Loading, Page, RecipeCard } from '../components/ui';
import { useCategories, useRecipes } from '../db/hooks';
import { sortRecipes } from '../lib/search';
import type { Category, Recipe } from '../lib/types';

function Shelf({ title, recipes, catById, moreLink }: { title: string; recipes: Recipe[]; catById: Map<string, Category>; moreLink?: string }) {
  if (recipes.length === 0) return null;
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {moreLink && <Link to={moreLink}>הכל</Link>}
      </div>
      <div className="hscroll">
        {recipes.map((r) => (
          <RecipeCard key={r.id} recipe={r} category={r.categoryId ? catById.get(r.categoryId) : undefined} compact />
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const recipes = useRecipes();
  const categories = useCategories();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  if (!recipes || !categories) return <Loading />;

  const catById = new Map(categories.map((c) => [c.id, c]));
  const counts = new Map<string, number>();
  for (const r of recipes) if (r.categoryId) counts.set(r.categoryId, (counts.get(r.categoryId) ?? 0) + 1);

  const favorites = sortRecipes(recipes.filter((r) => r.favorite), 'updated').slice(0, 10);
  const cooked = sortRecipes(recipes.filter((r) => r.lastCookedAt), 'cooked').slice(0, 10);
  const recent = sortRecipes(recipes, 'created').slice(0, 10);

  return (
    <Page title="ספר המתכונים שלי">
      <form
        role="search"
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(q.trim() ? `/recipes?q=${encodeURIComponent(q.trim())}` : '/recipes');
        }}
      >
        <Icon name="search" size={20} />
        <input
          type="search"
          enterKeyHint="search"
          aria-label="חיפוש מתכונים"
          placeholder="חיפוש מתכון, מצרך או תגית…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>

      <section className="section">
        <h2>קטגוריות</h2>
        <div className="tiles">
          {categories.map((c) => (
            <Link key={c.id} to={`/recipes?cat=${encodeURIComponent(c.id)}`} className="tile">
              <span className="tile-icon" aria-hidden="true">
                {c.icon}
              </span>
              <span className="tile-name">{c.name}</span>
              <span className="tile-count">{counts.get(c.id) ?? 0}</span>
            </Link>
          ))}
        </div>
      </section>

      <Shelf title="מועדפים" recipes={favorites} catById={catById} moreLink="/recipes?fav=1" />
      <Shelf title="הוכנו לאחרונה" recipes={cooked} catById={catById} moreLink="/recipes?sort=cooked" />
      <Shelf title="נוספו לאחרונה" recipes={recent} catById={catById} moreLink="/recipes?sort=created" />

      {recipes.length === 0 && (
        <div className="empty">
          <p>עוד אין מתכונים.</p>
          <Link to="/new" className="btn primary">
            <Icon name="plus" size={18} /> מתכון ראשון
          </Link>
        </div>
      )}
    </Page>
  );
}
