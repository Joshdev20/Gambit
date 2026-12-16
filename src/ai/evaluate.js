import {
  WHITE,
  PAWN,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  pieceType,
  colorIndex,
} from '../engine/constants.js';

// Piece-square tables are written from White's point of view, with the first
// row representing rank 8 (matching the engine's board indexing).
const MG_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const EG_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  80, 80, 80, 80, 80, 80, 80, 80,
  50, 50, 50, 50, 50, 50, 50, 50,
  30, 30, 30, 30, 30, 30, 30, 30,
  15, 15, 15, 15, 15, 15, 15, 15,
  5, 5, 5, 5, 5, 5, 5, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const MG_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];
const MG_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];
const MG_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];
const MG_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];
const MG_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];
const EG_KING = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const PST_MG = { [PAWN]: MG_PAWN, [KNIGHT]: MG_KNIGHT, [BISHOP]: MG_BISHOP, [ROOK]: MG_ROOK, [QUEEN]: MG_QUEEN, [KING]: MG_KING };
const PST_EG = {
  [PAWN]: EG_PAWN,
  [KNIGHT]: MG_KNIGHT,
  [BISHOP]: MG_BISHOP,
  [ROOK]: MG_ROOK,
  [QUEEN]: MG_QUEEN,
  [KING]: EG_KING,
};
const MATERIAL_MG = { [PAWN]: 100, [KNIGHT]: 320, [BISHOP]: 330, [ROOK]: 500, [QUEEN]: 900, [KING]: 0 };
const MATERIAL_EG = { [PAWN]: 120, [KNIGHT]: 300, [BISHOP]: 320, [ROOK]: 530, [QUEEN]: 950, [KING]: 0 };
const PASSED_BONUS = [0, 5, 12, 25, 45, 75, 120, 0];
const PHASE_WEIGHT = { [PAWN]: 0, [KNIGHT]: 1, [BISHOP]: 1, [ROOK]: 2, [QUEEN]: 4, [KING]: 0 };
const MAX_PHASE = 24;

const pawnFiles = [new Int8Array(8), new Int8Array(8)];
const enemyPawnFiles = [new Int8Array(8), new Int8Array(8)];

export function evaluate(position) {
  const { board } = position;
  let mg = 0;
  let eg = 0;
  let phase = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  pawnFiles[0].fill(0);
  pawnFiles[1].fill(0);
  enemyPawnFiles[0].fill(0);
  enemyPawnFiles[1].fill(0);

  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece) continue;
    const color = piece > 0 ? WHITE : -1;
    const type = pieceType(piece);
    const side = colorIndex(color);
    const row = sq >> 3;
    const col = sq & 7;
    const tableRow = color === WHITE ? row : 7 - row;
    const tableIndex = tableRow * 8 + col;
    const sign = color === WHITE ? 1 : -1;

    mg += sign * (MATERIAL_MG[type] + PST_MG[type][tableIndex]);
    eg += sign * (MATERIAL_EG[type] + PST_EG[type][tableIndex]);
    phase += PHASE_WEIGHT[type];

    if (type === PAWN) {
      pawnFiles[side][col]++;
      enemyPawnFiles[1 - side][col]++;
    } else if (type === BISHOP) {
      if (color === WHITE) whiteBishops++;
      else blackBishops++;
    }
  }

  // Pawn structure: doubled, isolated and passed pawns.
  for (let side = 0; side < 2; side++) {
    const color = side === 0 ? WHITE : -1;
    const sign = color === WHITE ? 1 : -1;
    const own = pawnFiles[side];
    const enemy = enemyPawnFiles[side];
    for (let col = 0; col < 8; col++) {
      if (own[col] === 0) continue;
      if (own[col] > 1) {
        mg -= sign * 12 * (own[col] - 1);
        eg -= sign * 20 * (own[col] - 1);
      }
      const isolated = (col === 0 || own[col - 1] === 0) && (col === 7 || own[col + 1] === 0);
      if (isolated) {
        mg -= sign * 14;
        eg -= sign * 18;
      }
    }
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row * 8 + col];
        if (piece !== color * PAWN) continue;
        let passed = true;
        for (let file = Math.max(0, col - 1); file <= Math.min(7, col + 1); file++) {
          if (enemy[file] === 0) continue;
          for (let r = row + (color === WHITE ? -1 : 1); r >= 0 && r < 8; r += color === WHITE ? -1 : 1) {
            if (board[r * 8 + file] === -color * PAWN) {
              passed = false;
              break;
            }
          }
          if (!passed) break;
        }
        if (!passed) continue;
        const relativeRank = color === WHITE ? 7 - row : row;
        mg += sign * PASSED_BONUS[relativeRank] * 0.6;
        eg += sign * PASSED_BONUS[relativeRank];
      }
    }
  }

  if (whiteBishops >= 2) {
    mg += 30;
    eg += 45;
  }
  if (blackBishops >= 2) {
    mg -= 30;
    eg -= 45;
  }

  // Rooks on open and semi-open files.
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || Math.abs(piece) !== ROOK) continue;
    const side = piece > 0 ? 0 : 1;
    const col = sq & 7;
    const sign = piece > 0 ? 1 : -1;
    if (pawnFiles[side][col] === 0) {
      mg += sign * (pawnFiles[1 - side][col] === 0 ? 22 : 11);
    }
  }

  // King pawn shield in the middlegame.
  for (const color of [WHITE, -1]) {
    const kingSq = position.kingSquare(color);
    if (kingSq < 0) continue;
    const row = kingSq >> 3;
    const col = kingSq & 7;
    const sign = color === WHITE ? 1 : -1;
    let shield = 0;
    for (let dc = -1; dc <= 1; dc++) {
      const file = col + dc;
      if (file < 0 || file > 7) continue;
      const ahead = row + (color === WHITE ? -1 : 1);
      if (ahead >= 0 && ahead < 8 && board[ahead * 8 + file] === color * PAWN) shield++;
      const two = row + (color === WHITE ? -2 : 2);
      if (two >= 0 && two < 8 && board[two * 8 + file] === color * PAWN) shield += 0.5;
    }
    mg += sign * shield * 9;
  }

  const phaseFactor = Math.min(1, phase / MAX_PHASE);
  return Math.round(mg * phaseFactor + eg * (1 - phaseFactor)) + 8;
}

export function hasNonPawnMaterial(position, color) {
  const { board } = position;
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || (piece > 0 ? WHITE : -1) !== color) continue;
    const type = pieceType(piece);
    if (type !== PAWN && type !== KING) return true;
  }
  return false;
}
