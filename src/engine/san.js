import {
  WHITE,
  PAWN,
  KING,
  FLAG_CAPTURE,
  FLAG_EP,
  FLAG_CASTLE,
  FLAG_PROMO,
  PROMO_LETTERS,
  LETTER_PIECES,
  fileOf,
  rankOf,
  moveFrom,
  moveTo,
  movePromo,
  moveFlags,
  squareName,
} from './constants.js';
import { generateLegalMoves } from './movegen.js';

export function moveToSan(position, move, legalMoves = null) {
  const from = moveFrom(move);
  const to = moveTo(move);
  const flags = moveFlags(move);
  const piece = position.board[from];
  if (!piece) return '';

  if (flags & FLAG_CASTLE) {
    const san = to > from ? 'O-O' : 'O-O-O';
    return san + checkSuffix(position, move);
  }

  const type = piece < 0 ? -piece : piece;
  const target = position.board[to];
  const isCapture = Boolean(flags & (FLAG_CAPTURE | FLAG_EP)) || Boolean(target && target * piece < 0);
  let san = '';

  if (type === PAWN) {
    if (isCapture) san += 'abcdefgh'[fileOf(from)] + 'x';
    san += squareName(to);
    if (flags & FLAG_PROMO) san += '=' + PROMO_LETTERS[movePromo(move)];
  } else {
    san += ' PNBRQK'[type];
    const others = (legalMoves || generateLegalMoves(position)).filter(
      (candidate) =>
        candidate !== move &&
        moveTo(candidate) === to &&
        moveFrom(candidate) !== from &&
        Math.abs(position.board[moveFrom(candidate)]) === type,
    );
    if (others.length) {
      const sameFile = others.some((candidate) => fileOf(moveFrom(candidate)) === fileOf(from));
      const sameRank = others.some((candidate) => rankOf(moveFrom(candidate)) === rankOf(from));
      if (!sameFile) san += 'abcdefgh'[fileOf(from)];
      else if (!sameRank) san += String(8 - rankOf(from));
      else san += squareName(from);
    }
    if (isCapture) san += 'x';
    san += squareName(to);
  }
  return san + checkSuffix(position, move);
}

function checkSuffix(position, move) {
  const undo = position.makeMove(move);
  const inCheck = position.inCheck(position.turn);
  let suffix = '';
  if (inCheck) suffix = generateLegalMoves(position).length === 0 ? '#' : '+';
  position.unmakeMove(move, undo);
  return suffix;
}

export function parseSan(position, input) {
  let san = String(input)
    .trim()
    .replace(/[+#!?]+$/g, '')
    .replace(/[!?]/g, '')
    .replace(/e\.p\.?$/i, '')
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O');

  const legal = generateLegalMoves(position);

  if (san === 'O-O' || san === 'O-O-O') {
    const castle = legal.find((move) => {
      if (!(moveFlags(move) & FLAG_CASTLE)) return false;
      return moveTo(move) > moveFrom(move) === (san === 'O-O');
    });
    return castle ?? null;
  }

  let promotion = 0;
  const promoMatch = san.match(/=?([QRBN])$/);
  if (promoMatch) {
    promotion = LETTER_PIECES[promoMatch[1]];
    san = san.slice(0, promoMatch.index).replace(/=$/, '');
  }

  const squareMatch = san.match(/([a-h][1-8])$/);
  if (!squareMatch) return null;
  const targetSq = squareMatch[1];
  san = san.slice(0, squareMatch.index);

  const isCapture = san.includes('x');
  san = san.replace('x', '');

  let type = PAWN;
  if (san.length && 'KQRBN'.includes(san[0])) {
    type = LETTER_PIECES[san[0]];
    san = san.slice(1);
  }

  const candidates = legal.filter((move) => {
    if (moveTo(move) !== squareNameToSq(targetSq)) return false;
    if (Math.abs(position.board[moveFrom(move)]) !== type) return false;
    if (Boolean(moveFlags(move) & (FLAG_CAPTURE | FLAG_EP)) !== isCapture) return false;
    if (promotion) {
      if (!(moveFlags(move) & FLAG_PROMO) || movePromo(move) !== promotion) return false;
    } else if (moveFlags(move) & FLAG_PROMO) {
      return false;
    }
    if (san) {
      const file = san.match(/[a-h]/)?.[0];
      const rank = san.match(/[1-8]/)?.[0];
      if (file && fileOf(moveFrom(move)) !== 'abcdefgh'.indexOf(file)) return false;
      if (rank && 8 - rankOf(moveFrom(move)) !== Number(rank)) return false;
    }
    return true;
  });

  return candidates.length === 1 ? candidates[0] : null;
}

function squareNameToSq(name) {
  return (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]);
}

export function isPromotionMove(position, from, to) {
  const piece = position.board[from];
  return piece && Math.abs(piece) === PAWN && (to >> 3 === 0 || to >> 3 === 7);
}

export { WHITE, KING };
