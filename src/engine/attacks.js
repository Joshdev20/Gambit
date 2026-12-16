import { WHITE, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, pieceType } from './constants.js';

const inBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

const KNIGHT_DELTAS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_DELTAS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export const KNIGHT_TARGETS = Array.from({ length: 64 }, () => []);
export const KING_TARGETS = Array.from({ length: 64 }, () => []);
export const PAWN_ATTACKS = { [WHITE]: Array.from({ length: 64 }, () => []), [-WHITE]: Array.from({ length: 64 }, () => []) };
export const BISHOP_RAYS = Array.from({ length: 64 }, () => []);
export const ROOK_RAYS = Array.from({ length: 64 }, () => []);
export const QUEEN_RAYS = Array.from({ length: 64 }, () => []);

for (let sq = 0; sq < 64; sq++) {
  const r = sq >> 3;
  const c = sq & 7;
  for (const [dr, dc] of KNIGHT_DELTAS) {
    if (inBoard(r + dr, c + dc)) KNIGHT_TARGETS[sq].push((r + dr) * 8 + c + dc);
  }
  for (const [dr, dc] of KING_DELTAS) {
    if (inBoard(r + dr, c + dc)) KING_TARGETS[sq].push((r + dr) * 8 + c + dc);
  }
  for (const dc of [-1, 1]) {
    const ar = r - 1;
    if (inBoard(ar, c + dc)) PAWN_ATTACKS[WHITE][sq].push(ar * 8 + c + dc);
    const br = r + 1;
    if (inBoard(br, c + dc)) PAWN_ATTACKS[-WHITE][sq].push(br * 8 + c + dc);
  }
  for (const [dr, dc] of BISHOP_DIRS) {
    const ray = [];
    let nr = r + dr;
    let nc = c + dc;
    while (inBoard(nr, nc)) {
      ray.push(nr * 8 + nc);
      nr += dr;
      nc += dc;
    }
    BISHOP_RAYS[sq].push(ray);
  }
  for (const [dr, dc] of ROOK_DIRS) {
    const ray = [];
    let nr = r + dr;
    let nc = c + dc;
    while (inBoard(nr, nc)) {
      ray.push(nr * 8 + nc);
      nr += dr;
      nc += dc;
    }
    ROOK_RAYS[sq].push(ray);
  }
  QUEEN_RAYS[sq] = [...BISHOP_RAYS[sq], ...ROOK_RAYS[sq]];
}

export function isSquareAttacked(board, sq, byColor) {
  const enemyPawn = byColor === WHITE ? PAWN : -PAWN;
  for (const from of PAWN_ATTACKS[byColor === WHITE ? -WHITE : WHITE][sq]) {
    if (board[from] === enemyPawn) return true;
  }
  for (const target of KNIGHT_TARGETS[sq]) {
    const piece = board[target];
    if (piece === byColor * KNIGHT) return true;
  }
  for (const target of KING_TARGETS[sq]) {
    if (board[target] === byColor * KING) return true;
  }
  const rook = byColor * ROOK;
  const queen = byColor * QUEEN;
  for (const ray of ROOK_RAYS[sq]) {
    for (const target of ray) {
      const piece = board[target];
      if (!piece) continue;
      if (piece === rook || piece === queen) return true;
      break;
    }
  }
  const bishop = byColor * BISHOP;
  for (const ray of BISHOP_RAYS[sq]) {
    for (const target of ray) {
      const piece = board[target];
      if (!piece) continue;
      if (piece === bishop || piece === queen) return true;
      break;
    }
  }
  return false;
}

export { pieceType };
