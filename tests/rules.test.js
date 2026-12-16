import { describe, it, expect } from 'vitest';
import { Game } from '../src/engine/game.js';
import { Position } from '../src/engine/position.js';
import { findMove, generateLegalMoves } from '../src/engine/movegen.js';
import { parseSan } from '../src/engine/san.js';

const play = (fen, sanList) => {
  const game = new Game(fen);
  for (const san of sanList) game.makeSan(san);
  return game;
};

describe('special moves', () => {
  it('allows castling and moves the rook', () => {
    const game = play(undefined, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']);
    expect(game.fen.startsWith('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1')).toBe(true);
  });

  it('forbids castling through an attacked square', () => {
    const position = new Position('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
    const castle = parseSan(position, 'O-O');
    expect(castle).toBeNull();
  });

  it('forbids castling out of check', () => {
    const position = new Position('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
    expect(parseSan(position, 'O-O-O')).toBeNull();
    expect(parseSan(position, 'O-O')).toBeNull();
    const sideAttacked = new Position('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(parseSan(sideAttacked, 'O-O')).toBeNull();
    expect(parseSan(sideAttacked, 'O-O-O')).not.toBeNull();
  });

  it('revokes castling rights when a rook is captured', () => {
    const game = play('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['Rxa8+']);
    expect(game.fen).toContain(' b Kk ');
  });

  it('executes en passant captures', () => {
    const game = play(undefined, ['e4', 'a6', 'e5', 'd5']);
    game.makeSan('exd6');
    expect(game.fen.startsWith('rnbqkbnr/1pp1pppp/p2P4/8')).toBe(true);
  });

  it('rejects en passant when it exposes the king', () => {
    const position = new Position('k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    expect(parseSan(position, 'exd6')).toBeNull();
  });

  it('promotes to each piece type', () => {
    const position = new Position('8/P7/8/8/8/8/8/k6K w - - 0 1');
    for (const piece of ['Q', 'R', 'B', 'N']) {
      const move = parseSan(position, `a8=${piece}`);
      expect(move).not.toBeNull();
      const copy = new Position(position.fen);
      copy.makeMove(move);
      expect(Math.abs(copy.board[0])).toBe(' PNBRQK'.indexOf(piece));
    }
  });
});

describe('game termination', () => {
  it('detects checkmate', () => {
    const game = play(undefined, ['f3', 'e5', 'g4', 'Qh4#']);
    expect(game.result).toBe('0-1');
    expect(game.termination).toBe('checkmate');
    expect(game.history.at(-1).san).toBe('Qh4#');
  });

  it('detects stalemate', () => {
    const game = play('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', []);
    expect(game.result).toBe('1/2-1/2');
    expect(game.termination).toBe('stalemate');
  });

  it('detects threefold repetition', () => {
    const game = play(undefined, ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
    expect(game.termination).toBe('threefold');
    expect(game.result).toBe('1/2-1/2');
  });

  it('flags a move that would repeat the position', () => {
    const game = play(undefined, ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1']);
    const repeat = parseSan(game.position, 'Ng8');
    const fresh = parseSan(game.position, 'e5');
    expect(game.moveSafety(repeat)).toMatchObject({ repeats: 3, fresh: false, safe: false });
    expect(game.moveSafety(fresh)).toMatchObject({ repeats: 1, fresh: true, safe: true });
  });

  it('detects the fifty-move rule', () => {
    const game = new Game('8/8/8/4k3/8/4K3/8/7R w - - 99 80');
    game.makeSan('Rh5+');
    expect(game.termination).toBe('fifty-move');
  });

  it('detects insufficient material', () => {
    const game = play('8/8/8/4k3/8/4K3/8/5B2 w - - 0 1', []);
    expect(game.termination).toBe('insufficient-material');
  });
});

describe('position integrity', () => {
  it('round-trips FEN', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    expect(new Position(fen).fen).toBe(fen);
  });

  it('keeps the incremental hash in sync through random play', () => {
    const position = new Position();
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const history = [];
    for (let i = 0; i < 120; i++) {
      const legal = generateLegalMoves(position);
      if (!legal.length) break;
      const move = legal[Math.floor(rand() * legal.length)];
      const undo = position.makeMove(move);
      history.push([move, undo]);
      const expected = new Position(position.fen).hashKey;
      expect(position.hashKey).toBe(expected);
    }
    while (history.length) {
      const [move, undo] = history.pop();
      position.unmakeMove(move, undo);
    }
    expect(position.fen).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  });

  it('finds legal moves by coordinates', () => {
    const position = new Position();
    expect(findMove(position, 52, 36)).not.toBeNull();
    expect(findMove(position, 52, 35)).toBeNull();
  });
});
