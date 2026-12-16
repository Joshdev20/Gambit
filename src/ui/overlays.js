import { PIECE_VALUES, QUEEN, ROOK, BISHOP, KNIGHT } from '../engine/constants.js';
import { pieceSvg } from './pieces.js';

const ICONS = { info: 'i-sparkles', success: 'i-check', error: 'i-x' };

export function toast(message, { type = 'info', duration = 3200 } = {}) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  while (stack.children.length >= 3) stack.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  el.innerHTML = `<svg class="icon"><use href="#${ICONS[type] || ICONS.info}"></use></svg><span></span>`;
  el.querySelector('span').textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 220);
  }, duration);
}

export function clearToasts() {
  document.getElementById('toastStack')?.replaceChildren();
}

export function askPromotion(color) {
  return new Promise((resolve) => {
    const dialog = document.getElementById('promotionDialog');
    const grid = document.getElementById('promotionGrid');
    grid.innerHTML = '';
    let settled = false;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      dialog.close();
      resolve(value);
    };

    for (const type of [QUEEN, ROOK, BISHOP, KNIGHT]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'promo-piece';
      button.setAttribute('aria-label', `Promote to ${['', '', 'knight', 'bishop', 'rook', 'queen'][type]}`);
      button.innerHTML = pieceSvg(color * type);
      button.addEventListener('click', () => finish(type));
      grid.appendChild(button);
    }

    dialog.addEventListener('close', () => finish(null), { once: true });
    dialog.showModal();
  });
}

export function askConfirm({ title, text, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.getElementById('confirmDialog');
    const titleEl = document.getElementById('confirmTitle');
    const textEl = document.getElementById('confirmText');
    const yes = document.getElementById('confirmYes');
    const no = document.getElementById('confirmNo');
    titleEl.textContent = title;
    textEl.textContent = text;
    yes.textContent = confirmLabel;
    yes.className = danger ? 'btn btn-danger' : 'btn btn-primary';

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      yes.removeEventListener('click', onYes);
      no.removeEventListener('click', onNo);
      dialog.removeEventListener('close', onClose);
      dialog.close();
      resolve(value);
    };
    const onYes = () => finish(true);
    const onNo = () => finish(false);
    const onClose = () => finish(false);
    yes.addEventListener('click', onYes);
    no.addEventListener('click', onNo);
    dialog.addEventListener('close', onClose);
    dialog.showModal();
  });
}

export function materialBalance(position) {
  let balance = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = position.board[sq];
    if (!piece) continue;
    const type = Math.abs(piece);
    if (type === 6) continue;
    balance += piece > 0 ? PIECE_VALUES[type] : -PIECE_VALUES[type];
  }
  return balance;
}
