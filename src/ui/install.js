import { toast } from './overlays.js';

const DISMISS_KEY = 'gambit.install.dismissed.v1';

let deferredPrompt = null;
let notice = null;
let installButton = null;
let dismissButton = null;
let hint = null;

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const isDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
};

const hideNotice = () => notice?.classList.add('is-hidden');

const showNotice = () => {
  if (!notice || isStandalone() || isDismissed()) return;
  notice.classList.remove('is-hidden');
};

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function setupInstallNotice() {
  notice = document.getElementById('installNotice');
  if (!notice) return;
  installButton = document.getElementById('installBtn');
  dismissButton = document.getElementById('installDismiss');
  hint = document.getElementById('installHint');

  if (isIOS()) hint.textContent = 'Tap Share → Add to Home Screen.';

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    showNotice();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    hideNotice();
    try {
      localStorage.removeItem(DISMISS_KEY);
    } catch {
      /* storage may be unavailable */
    }
    toast('Gambit is installed. It will open offline from your home screen.', { type: 'success' });
  });

  installButton?.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice.outcome === 'accepted') {
        hideNotice();
        toast('Installing Gambit…', { type: 'success' });
      }
      return;
    }
    toast(
      isIOS()
        ? 'To install, tap Share, then Add to Home Screen.'
        : 'To install, open your browser menu and choose “Install app” or “Add to Home Screen”.',
      { duration: 6500 },
    );
  });

  dismissButton?.addEventListener('click', () => {
    hideNotice();
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* storage may be unavailable */
    }
  });

  if (!isStandalone() && !isDismissed()) {
    setTimeout(showNotice, 1200);
  }
}
