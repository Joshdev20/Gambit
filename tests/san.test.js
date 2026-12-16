import { describe, it, expect } from 'vitest';
import { Position } from '../src/engine/position.js';
import { moveToSan, parseSan } from '../src/engine/san.js';
import { Game } from '../src/engine/game.js';
import { buildPgn, parsePgn } from '../src/engine/pgn.js';

describe('SAN', () => {
  it('disambiguates by file', () => {
    const position = new Position('8/8/8/8/8/8/8/R6R w - - 0 1');
    const move = parseSan(position, 'Rad1');
    expect(moveToSan(position, move)).toBe('Rad1');
  });

  it('disambiguates by rank', () => {
    const position = new Position('R7/8/8/8/8/8/8/R7 w - - 0 1');
    const move = parseSan(position, 'R1a4');
    expect(moveToSan(position, move)).toBe('R1a4');
  });

  it('records checks and mate', () => {
    const position = new Position('7k/8/8/8/8/8/8/R6K w - - 0 1');
    const move = parseSan(position, 'Ra8+');
    expect(moveToSan(position, move)).toBe('Ra8+');
  });

  it('parses and emits promotion SAN', () => {
    const position = new Position('8/P7/8/8/8/8/8/k6K w - - 0 1');
    const move = parseSan(position, 'a8=N');
    expect(moveToSan(position, move)).toBe('a8=N');
  });
});

describe('PGN', () => {
  it('round-trips a game', () => {
    const game = new Game();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6']) game.makeSan(san);
    const pgn = buildPgn(game, { White: 'Ada', Black: 'Engine' });
    const parsed = parsePgn(pgn);
    expect(parsed.headers.White).toBe('Ada');
    expect(parsed.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6']);

    const replay = new Game(parsed.startFen);
    for (const san of parsed.moves) replay.makeSan(san);
    expect(replay.fen).toBe(game.fen);
  });

  it('parses comments and variations', () => {
    const parsed = parsePgn('1. e4 {best by test} (1. d4 d5) e5 2. Nf3 Nc6 1/2-1/2');
    expect(parsed.moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(parsed.result).toBe('1/2-1/2');
  });
});
