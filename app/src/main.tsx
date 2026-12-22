import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { commonWords, readLang } from './lib/i18n';
import './index.css';

const draw = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (readLang() === 'zh') void commonWords().then(draw); else draw();
