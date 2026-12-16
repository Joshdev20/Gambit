import {
  WHITE,
  PAWN,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  CASTLE_WK,
  CASTLE_WQ,
  CASTLE_BK,
  CASTLE_BQ,
  FLAG_CAPTURE,
  FLAG_EP,
  FLAG_CASTLE,
  FLAG_DOUBLE,
  FLAG_PROMO,
  encodeMove,
  pieceType,
  moveFrom,
  moveTo,
  movePromo,
  moveFlags,
} from './constants.js';
import { KNIGHT_TARGETS, KING_TARGETS, BISHOP_RAYS, ROOK_RAYS, isSquareAttacked } from './attacks.js';

const PROMOTIONS = [QUEEN, ROOK, BISHOP, KNIGHT];

export function generatePseudoMoves(position, color = position.turn) {
  const { board } = position;
  const moves = [];
  const forward = color === WHITE ? -8 : 8;
  const startRank = color === WHITE ? 6 : 1;
  const promoRank = color === WHITE ? 0 : 7;

  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || (piece > 0 ? WHITE : -1) !== color) continue;
    const type = pieceType(piece);
    const file = from & 7;
    const rank = from >> 3;

    if (type === PAWN) {
      const one = from + forward;
      if (one >= 0 && one < 64 && !board[one]) {
        if (one >> 3 === promoRank) {
          for (const promo of PROMOTIONS) moves.push(encodeMove(from, one, promo, FLAG_PROMO));
        } else {
          moves.push(encodeMove(from, one));
          const two = from + forward * 2;
          if (rank === startRank && !board[two]) moves.push(encodeMove(from, two, 0, FLAG_DOUBLE));
        }
      }
      for (const dc of [-1, 1]) {
        const targetFile = file + dc;
        if (targetFile < 0 || targetFile > 7) continue;
        const to = from + forward + dc;
        if (to < 0 || to >= 64) continue;
        const target = board[to];
        if (target && (target > 0 ? WHITE : -1) !== color) {
          if (to >> 3 === promoRank) {
            for (const promo of PROMOTIONS) moves.push(encodeMove(from, to, promo, FLAG_CAPTURE | FLAG_PROMO));
          } else {
            moves.push(encodeMove(from, to, 0, FLAG_CAPTURE));
          }
        } else if (!target && to === position.ep) {
          moves.push(encodeMove(from, to, 0, FLAG_CAPTURE | FLAG_EP));
        }
      }
      continue;
    }

    if (type === KNIGHT) {
      for (const to of KNIGHT_TARGETS[from]) {
        const target = board[to];
        if (!target) moves.push(encodeMove(from, to));
        else if ((target > 0 ? WHITE : -1) !== color) moves.push(encodeMove(from, to, 0, FLAG_CAPTURE));
      }
      continue;
    }

    if (type === KING) {
      for (const to of KING_TARGETS[from]) {
        const target = board[to];
        if (!target) moves.push(encodeMove(from, to));
        else if ((target > 0 ? WHITE : -1) !== color) moves.push(encodeMove(from, to, 0, FLAG_CAPTURE));
      }
      const homeRank = color === WHITE ? 7 : 0;
      if (rank === homeRank && file === 4 && !isSquareAttacked(board, from, -color)) {
        const kingRight = color === WHITE ? CASTLE_WK : CASTLE_BK;
        const queenRight = color === WHITE ? CASTLE_WQ : CASTLE_BQ;
        const kingRook = board[from + 3];
        const queenRook = board[from - 4];
        if (
          position.castling & kingRight &&
          !board[from + 1] &&
          !board[from + 2] &&
          kingRook === color * ROOK &&
          !isSquareAttacked(board, from + 1, -color) &&
          !isSquareAttacked(board, from + 2, -color)
        ) {
          moves.push(encodeMove(from, from + 2, 0, FLAG_CASTLE));
        }
        if (
          position.castling & queenRight &&
          !board[from - 1] &&
          !board[from - 2] &&
          !board[from - 3] &&
          queenRook === color * ROOK &&
          !isSquareAttacked(board, from - 1, -color) &&
          !isSquareAttacked(board, from - 2, -color)
        ) {
          moves.push(encodeMove(from, from - 2, 0, FLAG_CASTLE));
        }
      }
      continue;
    }

    const rays =
      type === BISHOP ? BISHOP_RAYS[from] : type === ROOK ? ROOK_RAYS[from] : type === QUEEN ? [...BISHOP_RAYS[from], ...ROOK_RAYS[from]] : null;
    if (!rays) continue;
    for (const ray of rays) {
      for (const to of ray) {
        const target = board[to];
        if (!target) {
          moves.push(encodeMove(from, to));
          continue;
        }
        if ((target > 0 ? WHITE : -1) !== color) moves.push(encodeMove(from, to, 0, FLAG_CAPTURE));
        break;
      }
    }
  }
  return moves;
}

export function generateLegalMoves(position, color = position.turn) {
  const pseudo = generatePseudoMoves(position, color);
  const legal = [];
  for (const move of pseudo) {
    const undo = position.makeMove(move);
    if (!position.inCheck(color)) legal.push(move);
    position.unmakeMove(move, undo);
  }
  return legal;
}

export function isLegalMove(position, move) {
  const from = moveFrom(move);
  const piece = position.board[from];
  if (!piece || (piece > 0 ? WHITE : -1) !== position.turn) return false;
  const undo = position.makeMove(move);
  const legal = !position.inCheck(-position.turn);
  position.unmakeMove(move, undo);
  return legal;
}

export function findMove(position, from, to, promo = 0) {
  const legal = generateLegalMoves(position);
  return (
    legal.find(
      (move) =>
        moveFrom(move) === from &&
        moveTo(move) === to &&
        (promo ? movePromo(move) === promo : true) &&
        (!promo || moveFlags(move) & FLAG_PROMO),
    ) || null
  );
}

export function moveToUci(move) {
  const files = 'abcdefgh';
  const from = moveFrom(move);
  const to = moveTo(move);
  const promo = movePromo(move);
  return files[from & 7] + (8 - (from >> 3)) + files[to & 7] + (8 - (to >> 3)) + (promo ? 'nbrq'[promo - 2] : '');
}
