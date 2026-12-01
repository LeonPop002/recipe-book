import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ensureSeeded } from './db/repo';
import { SHARED_KEY } from './pages/Import';
import './styles.css';

// PWA share target (Android): another app shared text to us as ?title=&text=&url=. Hand it to the import screen.
const shared = new URLSearchParams(window.location.search);
if (shared.has('text') || shared.has('url')) {
  const title = shared.get('title') ?? '';
  const text = shared.get('text') ?? '';
  const url = shared.get('url') ?? '';
  const parts = [title && !text.includes(title) ? title : '', text, url && !text.includes(url) ? url : ''];
  sessionStorage.setItem(SHARED_KEY, parts.filter(Boolean).join('\n'));
  window.history.replaceState(null, '', `${window.location.pathname}#/import`);
}

// Ask the browser not to evict our IndexedDB data under storage pressure (data lives only on this device).
navigator.storage?.persist?.().catch(() => {});

ensureSeeded()
  .catch((e) => console.error('seed failed', e))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
