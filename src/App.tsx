import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './components/Icon';
import { Toaster, UpdatePrompt } from './components/ui';
import Home from './pages/Home';
import Import from './pages/Import';
import RecipeEdit from './pages/RecipeEdit';
import RecipeList from './pages/RecipeList';
import RecipeView from './pages/RecipeView';
import Settings from './pages/Settings';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'בית', icon: 'home', end: true },
  { to: '/recipes', label: 'מתכונים', icon: 'list' },
  { to: '/new', label: 'חדש', icon: 'plus' },
  { to: '/import', label: 'ייבוא', icon: 'clipboard' },
  { to: '/settings', label: 'הגדרות', icon: 'settings' },
];

function BottomNav() {
  const { pathname } = useLocation();
  // The edit form has its own sticky save bar.
  if (pathname === '/new' || pathname.endsWith('/edit')) return null;
  return (
    <nav className="bottomnav" aria-label="ניווט ראשי">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
          <Icon name={n.icon} />
          <span>{n.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default function App() {
  return (
    <HashRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/recipes" element={<RecipeList />} />
          <Route path="/recipe/:id" element={<RecipeView />} />
          <Route path="/recipe/:id/edit" element={<RecipeEdit />} />
          <Route path="/new" element={<RecipeEdit />} />
          <Route path="/import" element={<Import />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Home />} />
        </Routes>
        <BottomNav />
        <UpdatePrompt />
        <Toaster />
      </div>
    </HashRouter>
  );
}
