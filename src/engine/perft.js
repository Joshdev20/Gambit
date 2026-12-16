import { generateLegalMoves } from './movegen.js';

export function perft(position, depth) {
  if (depth === 0) return 1;
  const moves = generateLegalMoves(position);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) {
    const undo = position.makeMove(move);
    nodes += perft(position, depth - 1);
    position.unmakeMove(move, undo);
  }
  return nodes;
}

export function perftDivide(position, depth) {
  const result = {};
  const moves = generateLegalMoves(position);
  for (const move of moves) {
    const undo = position.makeMove(move);
    result[move] = perft(position, depth - 1);
    position.unmakeMove(move, undo);
  }
  return result;
}
