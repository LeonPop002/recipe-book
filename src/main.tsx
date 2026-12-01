import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ensureSeeded } from './db/repo';
import './styles.css';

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
