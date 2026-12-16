import '@fontsource-variable/inter';
import '@fontsource/instrument-serif/400.css';
import './styles/index.css';
import { loadPieceSprite } from './ui/pieces.js';
import { createApp } from './ui/app.js';
import { setupInstallNotice } from './ui/install.js';

async function boot() {
  await loadPieceSprite();
  createApp();
  setupInstallNotice();
  requestAnimationFrame(() => document.body.classList.add('is-ready'));
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Service worker registration failed', error);
    });
  });
}

boot().catch((error) => {
  console.error('Failed to start Gambit', error);
  document.body.innerHTML =
    '<div style="display:grid;place-items:center;min-height:100vh;font-family:sans-serif;color:#eee;background:#08090d">Unable to start the app. Check the console for details.</div>';
});
