export const WHITE = 1;
export const BLACK = -1;

export const EMPTY = 0;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = 'abcdefgh';

export const CASTLE_WK = 1;
export const CASTLE_WQ = 2;
export const CASTLE_BK = 4;
export const CASTLE_BQ = 8;

// Move encoding: 6 bits from, 6 bits to, 3 bits promotion type, 6 bits flags.
export const FLAG_CAPTURE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE = 4;
export const FLAG_DOUBLE = 8;
export const FLAG_PROMO = 16;

export const pieceType = (piece) => (piece < 0 ? -piece : piece);
export const pieceColor = (piece) => (piece > 0 ? WHITE : BLACK);

export const colorIndex = (color) => (color === WHITE ? 0 : 1);

export const fileOf = (sq) => sq & 7;
export const rankOf = (sq) => sq >> 3;

export const squareName = (sq) =>
  sq < 0 ? '-' : FILES[fileOf(sq)] + (8 - rankOf(sq));

export const parseSquare = (name) => {
  const file = FILES.indexOf(name[0]);
  const rank = Number(name[1]);
  if (file < 0 || !(rank >= 1 && rank <= 8)) return -1;
  return (8 - rank) * 8 + file;
};

export const encodeMove = (from, to, promo = 0, flags = 0) =>
  from | (to << 6) | (promo << 12) | (flags << 15);

export const moveFrom = (move) => move & 63;
export const moveTo = (move) => (move >> 6) & 63;
export const movePromo = (move) => (move >> 12) & 7;
export const moveFlags = (move) => (move >> 15) & 63;

export const PROMO_LETTERS = { [QUEEN]: 'Q', [ROOK]: 'R', [BISHOP]: 'B', [KNIGHT]: 'N' };
export const LETTER_PIECES = { P: PAWN, N: KNIGHT, B: BISHOP, R: ROOK, Q: QUEEN, K: KING };

export const PIECE_LETTERS = {
  [PAWN]: 'p',
  [KNIGHT]: 'n',
  [BISHOP]: 'b',
  [ROOK]: 'r',
  [QUEEN]: 'q',
  [KING]: 'k',
};

export const PIECE_VALUES = { [PAWN]: 100, [KNIGHT]: 320, [BISHOP]: 330, [ROOK]: 500, [QUEEN]: 900, [KING]: 20000 };
