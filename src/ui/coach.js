import {
  FLAG_EP,
  FLAG_CASTLE,
  FLAG_PROMO,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  PAWN,
  moveFrom,
  moveTo,
  moveFlags,
  movePromo,
  pieceType,
  squareName,
} from '../engine/constants.js';
import { Position } from '../engine/position.js';

const PIECE_NAMES = {
  [PAWN]: 'pawn',
  [KNIGHT]: 'knight',
  [BISHOP]: 'bishop',
  [ROOK]: 'rook',
  [QUEEN]: 'queen',
  [KING]: 'king',
};

const CENTER = new Set(['d4', 'e4', 'd5', 'e5']);
const WIDE_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5', 'c6', 'd6', 'e6', 'f6']);
function pieceName(piece) {
  return PIECE_NAMES[pieceType(piece)] || 'piece';
}

function sideOf(piece) {
  return piece > 0 ? 'w' : 'b';
}

export function describeMove(entry, moveNumber) {
  const move = entry.move;
  const flags = moveFlags(move);
  const from = moveFrom(move);
  const to = moveTo(move);
  const fromName = squareName(from);
  const toName = squareName(to);
  const before = new Position(entry.fenBefore);
  const moving = before.board[from];
  const type = pieceType(moving);
  const side = sideOf(moving);
  const color = side === 'w' ? 'White' : 'Black';
  const captured = entry.undo?.captured ? pieceType(entry.undo.captured) : 0;
  const san = entry.san;
  const isMate = san.endsWith('#');
  const isCheck = san.endsWith('+') || isMate;

  if (flags & FLAG_CASTLE) {
    return {
      idea: 'Castle to safety',
      body: `${color} castles. The king moves to a safer home and the rook becomes active at the same time.`,
      tip: 'Castling is usually the best way to protect your king. Try to castle within the first ten moves.',
    };
  }

  if (flags & FLAG_PROMO) {
    const promoted = PIECE_NAMES[movePromo(move)] || 'queen';
    return {
      idea: 'Promote the pawn',
      body: `${color}’s pawn reaches the last rank and becomes a ${promoted}. Promotion can change the balance of the game immediately.`,
      tip: 'A new queen is usually strongest, but a knight can sometimes give an immediate fork or check.',
    };
  }

  if (isMate) {
    return {
      idea: 'Deliver checkmate',
      body: `${color}’s ${pieceName(moving)} moves to ${toName} and gives checkmate. The enemy king is attacked and has no legal escape.`,
      tip: 'Checkmate ends the game at once. Look for checks, captures, and threats on every turn.',
    };
  }

  if (captured) {
    const captureText =
      flags & FLAG_EP
        ? `${color}’s pawn captures en passant on ${toName}.`
        : `${color}’s ${pieceName(moving)} captures the ${PIECE_NAMES[captured]} on ${toName}.`;
    return {
      idea: `Win the ${PIECE_NAMES[captured]}`,
      body: `${captureText} Captures remove an opponent’s piece, but the capturing piece can often be recaptured.`,
      tip: 'Before you capture, count attackers and defenders. A free piece is worth more than a flashy move.',
    };
  }

  if (isCheck) {
    return {
      idea: 'Give check',
      body: `${color}’s ${pieceName(moving)} moves to ${toName} and attacks the enemy king. The opponent must respond immediately.`,
      tip: 'Check can be answered by moving the king, blocking the attack, or capturing the checking piece.',
    };
  }

  if (type === PAWN) {
    if (CENTER.has(toName)) {
      return {
        idea: 'Control the centre',
        body: `${color} advances the pawn to ${toName}, claiming space in the centre. Central pawns control important squares and open paths for the bishops and queen.`,
        tip: 'The four central squares d4, e4, d5 and e5 are the most valuable real estate on the board.',
      };
    }
    if (WIDE_CENTER.has(toName)) {
      return {
        idea: 'Build a pawn centre',
        body: `${color} advances a pawn to ${toName}, supporting the centre and making it harder for the opponent to find good squares.`,
        tip: 'Pawns cannot move backward. Think twice before pushing a pawn away from your king.',
      };
    }
    return {
      idea: 'Gain space on the wing',
      body: `${color} advances the pawn from ${fromName} to ${toName}. Wing pawns can gain space or prepare a piece, but they do not develop a piece by themselves.`,
      tip: 'In the opening, develop knights and bishops before spending moves on wing pawns.',
    };
  }

  if (type === KNIGHT) {
    return {
      idea: 'Develop the knight',
      body: `${color} moves a knight to ${toName}. Knights jump in an L-shape and are strongest when they control central squares.`,
      tip: 'Knights are the only pieces that can jump over other pieces. Put them where they have many safe squares.',
    };
  }

  if (type === BISHOP) {
    return {
      idea: 'Develop the bishop',
      body: `${color} moves a bishop to ${toName}. Bishops attack along diagonals and become powerful on long, open lines.`,
      tip: 'Try to place bishops on diagonals that point toward the centre or the opponent’s king.',
    };
  }

  if (type === ROOK) {
    return {
      idea: 'Activate the rook',
      body: `${color} moves a rook to ${toName}. Rooks are strongest on open files and on the seventh rank, where they can attack pawns and cut off the king.`,
      tip: 'Connect your rooks and place them on files without pawns when the position opens up.',
    };
  }

  if (type === QUEEN) {
    const early = moveNumber <= 6;
    return {
      idea: 'Move the queen',
      body: `${color} brings the queen to ${toName}. The queen is the most powerful piece, combining the moves of a rook and a bishop.`,
      tip: early
        ? 'Bringing the queen out very early can make her a target. Develop knights and bishops first when you can.'
        : 'A queen is powerful but valuable. Keep her safe and avoid unnecessary trades.',
    };
  }

  if (type === KING) {
    return {
      idea: 'Improve the king',
      body: `${color} moves the king to ${toName}. King safety matters in every phase, especially before the board opens up.`,
      tip: 'Castling is usually safer than walking the king into the centre.',
    };
  }

  return {
    idea: 'Improve the position',
    body: `${color} moves the ${pieceName(moving)} from ${fromName} to ${toName}. Every move should have a purpose: develop a piece, control the centre, or improve safety.`,
    tip: 'Before moving, ask: what does this move threaten, and what does it leave undefended?',
  };
}

export function coachNotation(entry, index) {
  const before = new Position(entry.fenBefore);
  const piece = before.board[moveFrom(entry.move)];
  const side = piece > 0 ? 'w' : 'b';
  const moveNumber = Math.floor(index / 2) + 1;
  return `${moveNumber}${side === 'w' ? '.' : '…'} ${entry.san}`;
}

export function welcomeCoach(practice) {
  if (practice) {
    return {
      title: 'Welcome to practice',
      body: 'Tap a piece, then tap a highlighted square to move. After each move, your coach explains the idea in plain English. There is no clock, so you can take your time.',
      tip: 'Start with a central pawn, then develop your knights and bishops. Try to castle early.',
    };
  }
  return {
    title: 'Move coach',
    body: 'Select a move from the list to see a beginner-friendly explanation of what happened and why it matters.',
    tip: 'Use the arrow keys to step through the game, or click any move in the notes below.',
  };
}
