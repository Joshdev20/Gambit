import { START_FEN, WHITE, BLACK } from './constants.js';
import { Position, hasInsufficientMaterial } from './position.js';
import { generateLegalMoves } from './movegen.js';
import { moveToSan, parseSan } from './san.js';

export const RESULTS = {
  WHITE_WIN: '1-0',
  BLACK_WIN: '0-1',
  DRAW: '1/2-1/2',
  ONGOING: '*',
};

export class Game {
  constructor(fen = START_FEN) {
    this.startFen = fen;
    this.position = new Position(fen);
    this.history = [];
    this.hashHistory = [this.position.hashKey];
    this.result = RESULTS.ONGOING;
    this.termination = null;
    this.updateResult();
  }

  get turn() {
    return this.position.turn;
  }

  get fen() {
    return this.position.fen;
  }

  get lastMove() {
    return this.history.length ? this.history[this.history.length - 1].move : null;
  }

  legalMoves() {
    return generateLegalMoves(this.position);
  }

  makeMove(move) {
    if (this.result !== RESULTS.ONGOING) return null;
    const san = moveToSan(this.position, move);
    const fenBefore = this.position.fen;
    const undo = this.position.makeMove(move);
    const entry = { move, san, undo, fenBefore };
    this.history.push(entry);
    this.hashHistory.push(this.position.hashKey);
    this.updateResult();
    return entry;
  }

  makeSan(san) {
    const move = parseSan(this.position, san);
    if (move === null) throw new Error(`Illegal SAN: ${san}`);
    return this.makeMove(move);
  }

  undo() {
    if (!this.history.length) return null;
    const entry = this.history.pop();
    this.hashHistory.pop();
    this.position.unmakeMove(entry.move, entry.undo);
    this.result = RESULTS.ONGOING;
    this.termination = null;
    return entry;
  }

  repetitionCount() {
    const current = this.position.hashKey;
    let count = 0;
    for (const hash of this.hashHistory) if (hash === current) count++;
    return count;
  }

  moveSafety(move) {
    const next = new Position(this.fen);
    const undo = next.makeMove(move);
    const hash = next.hashKey;
    const repeats = this.hashHistory.filter((entry) => entry === hash).length + 1;
    const fiftyMove = next.halfmove >= 100;
    const insufficient = hasInsufficientMaterial(next);
    next.unmakeMove(move, undo);
    return {
      repeats,
      fiftyMove,
      insufficient,
      fresh: repeats === 1,
      safe: repeats < 3 && !fiftyMove && !insufficient,
    };
  }

  updateResult() {
    const legal = generateLegalMoves(this.position);
    if (legal.length === 0) {
      if (this.position.inCheck(this.position.turn)) {
        const winner = this.position.turn === WHITE ? BLACK : WHITE;
        this.result = winner === WHITE ? RESULTS.WHITE_WIN : RESULTS.BLACK_WIN;
        this.termination = 'checkmate';
      } else {
        this.result = RESULTS.DRAW;
        this.termination = 'stalemate';
      }
      return;
    }
    if (this.position.halfmove >= 100) {
      this.result = RESULTS.DRAW;
      this.termination = 'fifty-move';
      return;
    }
    if (this.repetitionCount() >= 3) {
      this.result = RESULTS.DRAW;
      this.termination = 'threefold';
      return;
    }
    if (hasInsufficientMaterial(this.position)) {
      this.result = RESULTS.DRAW;
      this.termination = 'insufficient-material';
      return;
    }
    this.result = RESULTS.ONGOING;
    this.termination = null;
  }

  status() {
    const legal = generateLegalMoves(this.position);
    const check = this.position.inCheck(this.position.turn);
    return {
      result: this.result,
      termination: this.termination,
      inCheck: check,
      legalMoves: legal,
      sideToMove: this.position.turn,
      over: this.result !== RESULTS.ONGOING,
    };
  }

  finish(result, termination) {
    this.result = result;
    this.termination = termination;
  }

  clonePosition() {
    return new Position(this.position.fen);
  }
}
