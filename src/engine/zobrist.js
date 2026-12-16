import { WHITE, pieceType, colorIndex } from './constants.js';

let seed = 0x2f6e2b1;
function nextInt() {
  seed ^= seed << 13;
  seed |= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  seed |= 0;
  return seed;
}

export const zPieceLo = new Int32Array(12 * 64);
export const zPieceHi = new Int32Array(12 * 64);
for (let i = 0; i < 12 * 64; i++) {
  zPieceLo[i] = nextInt();
  zPieceHi[i] = nextInt();
}

export const zCastleLo = new Int32Array(4);
export const zCastleHi = new Int32Array(4);
for (let i = 0; i < 4; i++) {
  zCastleLo[i] = nextInt();
  zCastleHi[i] = nextInt();
}

export const zEpLo = new Int32Array(8);
export const zEpHi = new Int32Array(8);
for (let i = 0; i < 8; i++) {
  zEpLo[i] = nextInt();
  zEpHi[i] = nextInt();
}

export const zTurnLo = nextInt();
export const zTurnHi = nextInt();

export const pieceKeyIndex = (piece) => colorIndex(piece > 0 ? WHITE : -WHITE) * 6 + pieceType(piece) - 1;

export const castleKeyIndex = (right) => (right === 1 ? 0 : right === 2 ? 1 : right === 4 ? 2 : 3);
