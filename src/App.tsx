import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './components/Icon';
import { TimerDock } from './components/Timers';
import { Toaster, UpdatePrompt } from './components/ui';
import { TimerRunner } from './lib/timerStore';
import CookMode from './pages/CookMode';
import GrillEdit from './pages/GrillEdit';
import GrillProfiles from './pages/GrillProfiles';
import Home from './pages/Home';
import Import from './pages/Import';
import RecipeEdit from './pages/RecipeEdit';
import RecipeList from './pages/RecipeList';
import ProfileEdit from './pages/ProfileEdit';
import ProfileView from './pages/ProfileView';
import RecipeView from './pages/RecipeView';
import Settings from './pages/Settings';

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'בית', icon: 'home', end: true },
  { to: '/recipes', label: 'מתכונים', icon: 'list' },
  { to: '/grill', label: 'גריל', icon: 'flame' },
  { to: '/new', label: 'חדש', icon: 'plus' },
  { to: '/import', label: 'ייבוא', icon: 'clipboard' },
  { to: '/settings', label: 'הגדרות', icon: 'settings' },
];

function BottomNav() {
  const { pathname } = useLocation();
  // Edit forms have their own sticky save bar.
  if (/\/(new|edit|cook)$/.test(pathname) || pathname.startsWith('/grills/')) return null;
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
          <Route path="/recipe/:id/cook" element={<CookMode />} />
          <Route path="/new" element={<RecipeEdit />} />
          <Route path="/import" element={<Import />} />
          <Route path="/grill" element={<GrillProfiles />} />
          <Route path="/grill/new" element={<ProfileEdit />} />
          <Route path="/grill/:id" element={<ProfileView />} />
          <Route path="/grill/:id/edit" element={<ProfileEdit />} />
          <Route path="/grills/:id" element={<GrillEdit />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Home />} />
        </Routes>
        <TimerDock />
        <BottomNav />
        <TimerRunner />
        <UpdatePrompt />
        <Toaster />
      </div>
    </HashRouter>
  );
}
