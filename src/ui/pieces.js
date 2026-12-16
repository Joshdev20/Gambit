import { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING } from '../engine/constants.js';

const LETTERS = {
  [PAWN]: 'p',
  [KNIGHT]: 'n',
  [BISHOP]: 'b',
  [ROOK]: 'r',
  [QUEEN]: 'q',
  [KING]: 'k',
};

export async function loadPieceSprite() {
  if (document.getElementById('piece-sprite')) return;
  try {
    const response = await fetch('/assets/pieces.svg');
    if (!response.ok) throw new Error('Sprite unavailable');
    const markup = await response.text();
    const container = document.createElement('div');
    container.id = 'piece-sprite';
    container.setAttribute('aria-hidden', 'true');
    container.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    container.innerHTML = markup;
    document.body.prepend(container);
  } catch (error) {
    console.warn('Unable to load piece artwork', error);
  }
}

export function pieceSvg(code) {
  const color = code > 0 ? 'w' : 'b';
  const type = Math.abs(code);
  const id = `${color}${LETTERS[type] || 'p'}`;
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#${id}"></use></svg>`;
}

export function pieceSymbol(code) {
  const color = code > 0 ? 'w' : 'b';
  const type = Math.abs(code);
  return `${color}${LETTERS[type] || 'p'}`;
}
