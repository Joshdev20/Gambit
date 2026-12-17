import {
  KING,
  FLAG_CASTLE,
  FLAG_EP,
  FLAG_CAPTURE,
  moveFrom,
  moveTo,
  moveFlags,
  pieceType,
  squareName,
} from '../engine/constants.js';
import { pieceSvg } from './pieces.js';

const FILES = 'abcdefgh';
const PIECE_NAMES = { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' };

export class BoardView {
  constructor({ board, squares, pieces, overlay, flash, rankCoords, fileCoords, onSquareClick, onSelect, onMove }) {
    this.boardEl = board;
    this.squaresEl = squares;
    this.piecesEl = pieces;
    this.overlayEl = overlay;
    this.flashEl = flash;
    this.rankCoordsEl = rankCoords;
    this.fileCoordsEl = fileCoords;
    this.onSquareClick = onSquareClick;
    this.onSelect = onSelect;
    this.onMove = onMove;

    this.squareEls = new Array(64);
    this.pieceEls = new Map();
    this.position = null;
    this.flipped = false;
    this.interactive = true;
    this.cursorSq = -1;
    this.drag = null;
    this.suppressClick = false;
    this.hoverSq = -1;

    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
  }

  mount() {
    for (let sq = 0; sq < 64; sq++) {
      const el = document.createElement('div');
      el.id = `sq-${squareName(sq)}`;
      el.dataset.sq = String(sq);
      el.setAttribute('role', 'gridcell');
      el.addEventListener('click', () => {
        if (this.suppressClick) {
          this.suppressClick = false;
          return;
        }
        this.onSquareClick(sq);
      });
      this.squareEls[sq] = el;
      this.squaresEl.appendChild(el);
    }
    this.piecesEl.addEventListener('pointerdown', (event) => this.handlePointerDown(event));
    this.piecesEl.addEventListener('click', (event) => {
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      const pieceEl = event.target.closest('.piece');
      if (pieceEl) this.onSquareClick(Number(pieceEl.dataset.sq));
    });
    if (this.rankCoordsEl) {
      this.rankCoordsEl.innerHTML = Array.from({ length: 8 }, () => '<span></span>').join('');
    }
    if (this.fileCoordsEl) {
      this.fileCoordsEl.innerHTML = Array.from({ length: 8 }, () => '<span></span>').join('');
    }
    this.layoutSquares();
  }

  setFlipped(flipped) {
    this.flipped = flipped;
    this.layoutSquares();
    for (const [el, data] of this.pieceEls) this.setPieceTransform(el, data.sq);
  }

  layoutSquares() {
    for (let dr = 0; dr < 8; dr++) {
      for (let dc = 0; dc < 8; dc++) {
        const sq = this.flipped ? (7 - dr) * 8 + (7 - dc) : dr * 8 + dc;
        this.squaresEl.appendChild(this.squareEls[sq]);
      }
    }
    if (this.rankCoordsEl) {
      const labels = [...this.rankCoordsEl.children];
      for (let displayRow = 0; displayRow < 8; displayRow++) {
        const row = this.flipped ? 7 - displayRow : displayRow;
        labels[displayRow].textContent = String(8 - row);
      }
    }
    if (this.fileCoordsEl) {
      const labels = [...this.fileCoordsEl.children];
      for (let displayCol = 0; displayCol < 8; displayCol++) {
        const col = this.flipped ? 7 - displayCol : displayCol;
        labels[displayCol].textContent = FILES[col];
      }
    }
  }

  displayCoords(sq) {
    const row = sq >> 3;
    const col = sq & 7;
    return {
      x: this.flipped ? 7 - col : col,
      y: this.flipped ? 7 - row : row,
    };
  }

  setPieceTransform(el, sq) {
    const { x, y } = this.displayCoords(sq);
    const transform = `translate3d(${x * 100}%, ${y * 100}%, 0)`;
    el.style.transform = transform;
    el.style.setProperty('--piece-transform', transform);
  }

  createPiece(code, sq) {
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.sq = String(sq);
    el.dataset.code = String(code);
    el.setAttribute('role', 'img');
    el.innerHTML = pieceSvg(code);
    this.updatePieceAria(el, code, sq);
    this.setPieceTransform(el, sq);
    this.piecesEl.appendChild(el);
    return el;
  }

  updatePieceAria(el, code, sq) {
    el.setAttribute('aria-label', `${code > 0 ? 'White' : 'Black'} ${PIECE_NAMES[pieceType(code)]} on ${squareName(sq)}`);
  }

  render({
    position,
    lastMove = null,
    selectedSq = -1,
    legalMoves = [],
    checkSq = -1,
    hintMove = null,
    cursorSq = -1,
    interactive = true,
    reviewing = false,
    thinking = false,
    coords = true,
    showHints = true,
    animate = true,
  }) {
    this.position = position;
    this.interactive = interactive;
    this.cursorSq = cursorSq;
    this.boardEl.classList.toggle('show-coords', coords);
    this.boardEl.classList.toggle('is-reviewing', reviewing);
    this.boardEl.classList.toggle('is-thinking', thinking);
    if (!animate) this.boardEl.classList.add('no-anim');

    const legalTargets = new Map();
    for (const move of legalMoves) legalTargets.set(moveTo(move), move);

    for (let sq = 0; sq < 64; sq++) {
      const el = this.squareEls[sq];
      const code = position.board[sq];
      const isLight = ((sq >> 3) + (sq & 7)) % 2 === 0;
      let className = `sq ${isLight ? 'light' : 'dark'}`;
      if (lastMove && (moveFrom(lastMove) === sq || moveTo(lastMove) === sq)) className += ' is-last';
      if (sq === selectedSq) className += ' is-selected';
      if (sq === checkSq) className += ' is-check';
      if (sq === this.cursorSq) className += ' is-cursor';
      if (hintMove && moveFrom(hintMove) === sq) className += ' is-hint-from';
      if (hintMove && moveTo(hintMove) === sq) className += ' is-hint';
      if (legalTargets.has(sq) && showHints) {
        const move = legalTargets.get(sq);
        const isCapture = Boolean(moveFlags(move) & (FLAG_CAPTURE | FLAG_EP)) || Boolean(code);
        className += isCapture ? ' is-capture' : ' is-legal';
      }
      el.className = className;
      el.setAttribute('aria-selected', sq === selectedSq ? 'true' : 'false');
      const pieceLabel = code ? `${code > 0 ? 'White' : 'Black'} ${PIECE_NAMES[pieceType(code)]}` : 'Empty';
      el.setAttribute('aria-label', `${squareName(sq)}, ${pieceLabel}${sq === checkSq ? ', in check' : ''}`);
    }

    this.syncPieces(position, lastMove, animate);

    this.overlayEl.innerHTML = '';
    if (hintMove) this.drawArrow(hintMove, 'hint');

    if (!animate) {
      requestAnimationFrame(() => this.boardEl.classList.remove('no-anim'));
    }
  }

  syncPieces(position, lastMove, animate) {
    const desired = [];
    for (let sq = 0; sq < 64; sq++) {
      const code = position.board[sq];
      if (code) desired.push({ sq, code, done: false });
    }
    const entries = [...this.pieceEls.entries()];
    const used = new Set();
    const next = new Map();

    const take = (predicate) => {
      const hit = entries.find(([el, data]) => !used.has(el) && predicate(data));
      if (hit) {
        used.add(hit[0]);
        return hit;
      }
      return null;
    };

    for (const target of desired) {
      const hit = take((data) => data.sq === target.sq && data.code === target.code);
      if (hit) {
        target.done = true;
        next.set(hit[0], { sq: target.sq, code: target.code });
      }
    }

    if (lastMove) {
      const from = moveFrom(lastMove);
      const to = moveTo(lastMove);
      const moved = desired.find((item) => !item.done && item.sq === to);
      if (moved) {
        const hit = take((data) => data.sq === from && data.code === moved.code);
        if (hit) {
          moved.done = true;
          next.set(hit[0], { sq: to, code: moved.code });
        }
      }
      if (moveFlags(lastMove) & FLAG_CASTLE) {
        const rookFrom = to > from ? to + 1 : to - 2;
        const rookTo = to > from ? to - 1 : to + 1;
        const rook = desired.find((item) => !item.done && item.sq === rookTo);
        if (rook) {
          const hit = take((data) => data.sq === rookFrom && data.code === rook.code);
          if (hit) {
            rook.done = true;
            next.set(hit[0], { sq: rookTo, code: rook.code });
          }
        }
      }
    }

    for (const target of desired) {
      if (target.done) continue;
      const el = this.createPiece(target.code, target.sq);
      if (animate) el.classList.add('is-entering');
      next.set(el, { sq: target.sq, code: target.code });
    }

    for (const [el] of entries) {
      if (used.has(el)) continue;
      if (animate) {
        el.classList.add('is-leaving');
        setTimeout(() => el.remove(), 170);
      } else {
        el.remove();
      }
    }

    for (const [el, data] of next) {
      if (el.dataset.sq !== String(data.sq)) {
        el.dataset.sq = String(data.sq);
        this.setPieceTransform(el, data.sq);
      }
      if (el.dataset.code !== String(data.code)) {
        el.dataset.code = String(data.code);
        el.innerHTML = pieceSvg(data.code);
      }
      this.updatePieceAria(el, data.code, data.sq);
    }

    this.pieceEls = next;
  }

  handlePointerDown(event) {
    if (!this.interactive || event.button > 0) return;
    const pieceEl = event.target.closest('.piece');
    if (!pieceEl || !this.position) return;
    const sq = Number(pieceEl.dataset.sq);
    const code = this.position.board[sq];
    if (!code) return;
    if (code > 0 !== this.position.turn > 0) return;

    this.onSelect(sq);
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      from: sq,
      el: pieceEl,
      active: false,
      ghost: null,
    };
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  handlePointerMove(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    const distance = Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY);
    if (!this.drag.active && distance < 5) return;
    event.preventDefault();

    if (!this.drag.active) {
      this.drag.active = true;
      const rect = this.boardEl.getBoundingClientRect();
      const size = rect.width / 8;
      const ghost = this.drag.el.cloneNode(true);
      ghost.className = 'drag-ghost';
      ghost.style.width = `${size}px`;
      ghost.style.height = `${size}px`;
      ghost.removeAttribute('data-sq');
      document.body.appendChild(ghost);
      this.drag.ghost = ghost;
      this.drag.el.style.opacity = '0';
    }

    this.drag.ghost.style.left = `${event.clientX}px`;
    this.drag.ghost.style.top = `${event.clientY}px`;

    const squareEl = document.elementFromPoint(event.clientX, event.clientY)?.closest('.sq');
    const sq = squareEl ? Number(squareEl.dataset.sq) : -1;
    if (sq !== this.hoverSq) {
      if (this.hoverSq >= 0) this.squareEls[this.hoverSq].classList.remove('is-drop');
      this.hoverSq = sq;
      if (sq >= 0) this.squareEls[sq].classList.add('is-drop');
    }
  }

  handlePointerUp(event) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    const { from, el, ghost, active } = this.drag;
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    if (ghost) ghost.remove();
    el.style.opacity = '';
    if (this.hoverSq >= 0) this.squareEls[this.hoverSq].classList.remove('is-drop');
    this.hoverSq = -1;
    this.drag = null;

    if (!active) return;
    this.suppressClick = true;
    setTimeout(() => {
      this.suppressClick = false;
    }, 0);

    const squareEl = document.elementFromPoint(event.clientX, event.clientY)?.closest('.sq');
    if (!squareEl) return;
    const to = Number(squareEl.dataset.sq);
    if (to !== from) this.onMove(from, to);
  }

  drawArrow(move, kind = 'analysis') {
    const from = moveFrom(move);
    const to = moveTo(move);
    const start = this.displayCoords(from);
    const end = this.displayCoords(to);
    const x1 = start.x + 0.5;
    const y1 = start.y + 0.5;
    const x2 = end.x + 0.5;
    const y2 = end.y + 0.5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length < 0.2) return;
    const ux = dx / length;
    const uy = dy / length;
    const tailInset = kind === 'hint' ? 0.16 : 0.24;
    const headInset = kind === 'hint' ? 0.34 : 0.3;
    const tailX = x1 + ux * tailInset;
    const tailY = y1 + uy * tailInset;
    const headX = x2 - ux * headInset;
    const headY = y2 - uy * headInset;
    const headLength = kind === 'hint' ? 0.4 : 0.3;
    const spread = kind === 'hint' ? 0.24 : 0.18;
    const leftX = headX - ux * headLength - uy * spread;
    const leftY = headY - uy * headLength + ux * spread;
    const rightX = headX - ux * headLength + uy * spread;
    const rightY = headY - uy * headLength - ux * spread;
    const suffix = kind === 'hint' ? ' arrow-line--hint' : '';
    const headSuffix = kind === 'hint' ? ' arrow-head--hint' : '';
    this.overlayEl.insertAdjacentHTML(
      'beforeend',
      `<line class="arrow-line${suffix}" x1="${tailX}" y1="${tailY}" x2="${headX}" y2="${headY}" vector-effect="non-scaling-stroke" />
       <polygon class="arrow-head${headSuffix}" points="${headX},${headY} ${leftX},${leftY} ${rightX},${rightY}" />`,
    );
  }

  clearArrows() {
    this.overlayEl.innerHTML = '';
  }

  flash(type) {
    this.flashEl.classList.remove('is-check', 'is-move');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add(type === 'check' ? 'is-check' : 'is-move');
  }

  setCursor(sq) {
    if (this.cursorSq >= 0) this.squareEls[this.cursorSq]?.classList.remove('is-cursor');
    this.cursorSq = sq;
    if (sq >= 0) this.squareEls[sq]?.classList.add('is-cursor');
  }

  focusSquare(sq) {
    this.setCursor(sq);
  }

  getSquareFromPoint(x, y) {
    const el = document.elementFromPoint(x, y)?.closest('.sq');
    return el ? Number(el.dataset.sq) : -1;
  }
}
