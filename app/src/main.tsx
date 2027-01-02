import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { commonWords, readLang } from './lib/i18n';
import { watchFaults } from './lib/faults';
import './index.css';

watchFaults();

/* Inside somebody else's page the portal could be laid under buttons of theirs: there it shows a way to itself and nothing more. */
function inSomebodysPage(): boolean {
  if (window.top === window.self) return false;
  try { return window.top!.location.origin !== location.origin; } catch { return true; }
}
function wayOut(): void {
  const a = document.createElement('a'); a.href = `${location.origin}/portal/`; a.target = '_top'; a.textContent = 'my.facerinna.com/portal'; a.style.cssText = 'display:block;padding:2rem;font:600 1rem system-ui;color:#0A5480';
  document.getElementById('root')!.replaceChildren(a);
}
const draw = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (inSomebodysPage()) wayOut();
else if (readLang() === 'zh') void commonWords().then(draw); else draw();
