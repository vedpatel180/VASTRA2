import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {attemptChunkReloadOnce, clearChunkReloadFlag} from './lib/lazyWithRetry.ts';
import {LocaleProvider} from './lib/locale-context.tsx';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  attemptChunkReloadOnce(window.sessionStorage, () => window.location.reload());
});

createRoot(document.getElementById('root')!).render(
  <LocaleProvider>
    <App />
  </LocaleProvider>,
);

clearChunkReloadFlag();

