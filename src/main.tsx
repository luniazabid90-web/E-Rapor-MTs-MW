import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Capture early beforeinstallprompt before React mounts so standalone tabs never miss it
declare global {
  interface Window {
    __deferredInstallPrompt?: Event | null;
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__deferredInstallPrompt = e;
  window.dispatchEvent(new Event('erapor:pwa-install-ready'));
});

window.addEventListener('appinstalled', () => {
  window.__deferredInstallPrompt = null;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration skipped if blocked by environment
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
