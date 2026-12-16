import {
  WHITE,
  BLACK,
  PAWN,
  KING,
  START_FEN,
  CASTLE_WK,
  CASTLE_WQ,
  CASTLE_BK,
  CASTLE_BQ,
  FLAG_EP,
  FLAG_CASTLE,
  FLAG_DOUBLE,
  FLAG_PROMO,
  PIECE_LETTERS,
  LETTER_PIECES,
  pieceType,
  colorIndex,
  fileOf,
  moveFrom,
  moveTo,
  movePromo,
  moveFlags,
} from './constants.js';
import {
  zPieceLo,
  zPieceHi,
  zCastleLo,
  zCastleHi,
  zEpLo,
  zEpHi,
  zTurnLo,
  zTurnHi,
  pieceKeyIndex,
  castleKeyIndex,
} from './zobrist.js';
import { isSquareAttacked } from './attacks.js';

// Squares whose vacating or occupation revokes castling rights keep every
// other right intact, so masks are "everything except" rather than "only".
const CASTLE_MASK = new Int8Array(64).fill(15);
CASTLE_MASK[60] = 15 & ~(CASTLE_WK | CASTLE_WQ);
CASTLE_MASK[56] = 15 & ~CASTLE_WQ;
CASTLE_MASK[63] = 15 & ~CASTLE_WK;
CASTLE_MASK[4] = 15 & ~(CASTLE_BK | CASTLE_BQ);
CASTLE_MASK[0] = 15 & ~CASTLE_BQ;
CASTLE_MASK[7] = 15 & ~CASTLE_BK;

export class Position {
  constructor(fen = START_FEN) {
    this.board = new Int8Array(64);
    this.turn = WHITE;
    this.castling = 0;
    this.ep = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.hashLo = 0;
    this.hashHi = 0;
    this.kings = [-1, -1];
    this.setFen(fen);
  }

  setFen(fen) {
    const parts = String(fen).trim().split(/\s+/);
    if (parts.length < 4) throw new Error(`Invalid FEN: ${fen}`);
    const [placement, turn, castling, ep, halfmove = '0', fullmove = '1'] = parts;
    this.board.fill(0);
    this.kings = [-1, -1];

    const ranks = placement.split('/');
    if (ranks.length !== 8) throw new Error(`Invalid FEN board: ${placement}`);
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of ranks[r]) {
        if (ch >= '1' && ch <= '8') {
          c += Number(ch);
          continue;
        }
        const type = LETTER_PIECES[ch.toUpperCase()];
        if (!type || c > 7) throw new Error(`Invalid FEN board: ${placement}`);
        const color = ch === ch.toUpperCase() ? WHITE : BLACK;
        const sq = r * 8 + c;
        this.board[sq] = color * type;
        if (type === KING) this.kings[colorIndex(color)] = sq;
        c++;
      }
      if (c !== 8) throw new Error(`Invalid FEN rank: ${ranks[r]}`);
    }

    this.turn = turn === 'b' ? BLACK : WHITE;
    this.castling = 0;
    if (castling.includes('K')) this.castling |= CASTLE_WK;
    if (castling.includes('Q')) this.castling |= CASTLE_WQ;
    if (castling.includes('k')) this.castling |= CASTLE_BK;
    if (castling.includes('q')) this.castling |= CASTLE_BQ;
    this.ep = ep === '-' ? -1 : (8 - Number(ep[1])) * 8 + 'abcdefgh'.indexOf(ep[0]);
    this.halfmove = Number(halfmove) || 0;
    this.fullmove = Number(fullmove) || 1;
    this.computeHash();
  }

  get fen() {
    let placement = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const piece = this.board[r * 8 + c];
        if (!piece) {
          empty++;
          continue;
        }
        if (empty) {
          placement += empty;
          empty = 0;
        }
        const letter = PIECE_LETTERS[pieceType(piece)];
        placement += piece > 0 ? letter.toUpperCase() : letter;
      }
      if (empty) placement += empty;
      if (r < 7) placement += '/';
    }
    let castling = '';
    if (this.castling & CASTLE_WK) castling += 'K';
    if (this.castling & CASTLE_WQ) castling += 'Q';
    if (this.castling & CASTLE_BK) castling += 'k';
    if (this.castling & CASTLE_BQ) castling += 'q';
    const ep = this.ep >= 0 ? 'abcdefgh'[fileOf(this.ep)] + (8 - (this.ep >> 3)) : '-';
    return `${placement} ${this.turn === WHITE ? 'w' : 'b'} ${castling || '-'} ${ep} ${this.halfmove} ${this.fullmove}`;
  }

  get hashKey() {
    return (this.hashHi & 0x1fffff) * 4294967296 + (this.hashLo >>> 0);
  }

  computeHash() {
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < 64; sq++) {
      const piece = this.board[sq];
      if (!piece) continue;
      const idx = pieceKeyIndex(piece) * 64 + sq;
      lo ^= zPieceLo[idx];
      hi ^= zPieceHi[idx];
    }
    for (let right = 1; right <= 8; right <<= 1) {
      if (!(this.castling & right)) continue;
      const idx = castleKeyIndex(right);
      lo ^= zCastleLo[idx];
      hi ^= zCastleHi[idx];
    }
    if (this.ep >= 0) {
      lo ^= zEpLo[fileOf(this.ep)];
      hi ^= zEpHi[fileOf(this.ep)];
    }
    if (this.turn === BLACK) {
      lo ^= zTurnLo;
      hi ^= zTurnHi;
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  pieceAt(sq) {
    return this.board[sq];
  }

  kingSquare(color) {
    return this.kings[colorIndex(color)];
  }

  inCheck(color = this.turn) {
    const kingSq = this.kings[colorIndex(color)];
    return kingSq >= 0 && isSquareAttacked(this.board, kingSq, -color);
  }

  makeMove(move) {
    const board = this.board;
    const from = moveFrom(move);
    const to = moveTo(move);
    const flags = moveFlags(move);
    const promo = movePromo(move);
    const piece = board[from];
    const us = this.turn;
    const capturedSq = flags & FLAG_EP ? to + (us === WHITE ? 8 : -8) : to;
    const captured = board[capturedSq];
    const undo = {
      captured,
      capturedSq,
      castling: this.castling,
      ep: this.ep,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      hashLo: this.hashLo,
      hashHi: this.hashHi,
    };

    let lo = this.hashLo ^ zTurnLo;
    let hi = this.hashHi ^ zTurnHi;

    if (captured) {
      const idx = pieceKeyIndex(captured) * 64 + capturedSq;
      lo ^= zPieceLo[idx];
      hi ^= zPieceHi[idx];
      board[capturedSq] = 0;
    }

    const fromIdx = pieceKeyIndex(piece) * 64 + from;
    lo ^= zPieceLo[fromIdx];
    hi ^= zPieceHi[fromIdx];
    board[from] = 0;

    const placed = promo ? us * promo : piece;
    board[to] = placed;
    const toIdx = pieceKeyIndex(placed) * 64 + to;
    lo ^= zPieceLo[toIdx];
    hi ^= zPieceHi[toIdx];

    if (flags & FLAG_CASTLE) {
      const rookFrom = to > from ? to + 1 : to - 2;
      const rookTo = to > from ? to - 1 : to + 1;
      const rook = board[rookFrom];
      board[rookFrom] = 0;
      board[rookTo] = rook;
      const a = pieceKeyIndex(rook) * 64 + rookFrom;
      const b = pieceKeyIndex(rook) * 64 + rookTo;
      lo ^= zPieceLo[a] ^ zPieceLo[b];
      hi ^= zPieceHi[a] ^ zPieceHi[b];
    }

    for (let right = 1; right <= 8; right <<= 1) {
      if (!(this.castling & right)) continue;
      const idx = castleKeyIndex(right);
      lo ^= zCastleLo[idx];
      hi ^= zCastleHi[idx];
    }
    if (this.ep >= 0) {
      lo ^= zEpLo[fileOf(this.ep)];
      hi ^= zEpHi[fileOf(this.ep)];
    }

    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];

    if (flags & FLAG_DOUBLE) {
      const epSq = (from + to) >> 1;
      const left = to & 7 ? board[to - 1] : 0;
      const right = (to & 7) !== 7 ? board[to + 1] : 0;
      this.ep = left === -us * PAWN || right === -us * PAWN ? epSq : -1;
    } else {
      this.ep = -1;
    }

    for (let right = 1; right <= 8; right <<= 1) {
      if (!(this.castling & right)) continue;
      const idx = castleKeyIndex(right);
      lo ^= zCastleLo[idx];
      hi ^= zCastleHi[idx];
    }
    if (this.ep >= 0) {
      lo ^= zEpLo[fileOf(this.ep)];
      hi ^= zEpHi[fileOf(this.ep)];
    }

    this.hashLo = lo;
    this.hashHi = hi;

    if (pieceType(piece) === PAWN || captured) this.halfmove = 0;
    else this.halfmove++;
    if (us === BLACK) this.fullmove++;
    this.turn = -us;

    if (pieceType(piece) === KING) this.kings[colorIndex(us)] = to;
    return undo;
  }

  unmakeMove(move, undo) {
    const board = this.board;
    const from = moveFrom(move);
    const to = moveTo(move);
    const flags = moveFlags(move);
    const promo = movePromo(move);
    this.turn = -this.turn;
    const us = this.turn;

    const placed = board[to];
    board[to] = 0;
    board[from] = promo ? us * PAWN : placed;
    if (undo.captured) board[undo.capturedSq] = undo.captured;

    if (flags & FLAG_CASTLE) {
      const rookFrom = to > from ? to + 1 : to - 2;
      const rookTo = to > from ? to - 1 : to + 1;
      board[rookFrom] = board[rookTo];
      board[rookTo] = 0;
    }

    this.castling = undo.castling;
    this.ep = undo.ep;
    this.halfmove = undo.halfmove;
    this.fullmove = undo.fullmove;
    this.hashLo = undo.hashLo;
    this.hashHi = undo.hashHi;

    if (pieceType(placed) === KING) this.kings[colorIndex(us)] = from;
  }

  makeNullMove() {
    const undo = {
      ep: this.ep,
      halfmove: this.halfmove,
      hashLo: this.hashLo,
      hashHi: this.hashHi,
    };
    let lo = this.hashLo ^ zTurnLo;
    let hi = this.hashHi ^ zTurnHi;
    if (this.ep >= 0) {
      lo ^= zEpLo[fileOf(this.ep)];
      hi ^= zEpHi[fileOf(this.ep)];
    }
    this.ep = -1;
    this.turn = -this.turn;
    this.halfmove++;
    this.hashLo = lo;
    this.hashHi = hi;
    return undo;
  }

  unmakeNullMove(undo) {
    this.turn = -this.turn;
    this.ep = undo.ep;
    this.halfmove = undo.halfmove;
    this.hashLo = undo.hashLo;
    this.hashHi = undo.hashHi;
  }
}

export function hasInsufficientMaterial(position) {
  const pieces = { [WHITE]: [], [BLACK]: [] };
  for (let sq = 0; sq < 64; sq++) {
    const piece = position.board[sq];
    if (!piece) continue;
    const type = pieceType(piece);
    if (type === KING) continue;
    pieces[piece > 0 ? WHITE : BLACK].push({ type, sq });
  }
  const all = [...pieces[WHITE], ...pieces[BLACK]];
  if (all.length === 0) return true;
  if (all.length === 1 && (all[0].type === 2 || all[0].type === 3)) return true;
  if (all.length === 2 && all.every((p) => p.type === 3)) {
    const squareColor = (sq) => ((sq >> 3) + (sq & 7)) & 1;
    return squareColor(all[0].sq) === squareColor(all[1].sq);
  }
  return false;
}
