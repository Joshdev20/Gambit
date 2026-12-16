import { Position } from '../engine/position.js';
import { parseSan } from '../engine/san.js';
import { generateLegalMoves } from '../engine/movegen.js';
import { FLAG_CAPTURE, FLAG_EP, moveFlags, moveTo } from '../engine/constants.js';
import { Searcher } from './search.js';
import { LEVELS } from './levels.js';
import { getBookMove } from './book.js';

const searcher = new Searcher();

self.onmessage = (event) => {
  const data = event.data || {};
  if (data.command === 'stop') {
    searcher.abort();
    return;
  }
  if (data.command !== 'search' && data.command !== 'analyze') return;

  const { id, fen, level, history = [], timeMs, maxDepth } = data;
  try {
    const position = new Position(fen);
    const config = LEVELS[level] || LEVELS.intermediate;

    if (data.command === 'search' && config.gentle) {
      const moves = generateLegalMoves(position);
      if (!moves.length) {
        self.postMessage({ id, type: 'result', move: null, score: 0, depth: 0, nodes: 0, timeMs: 0, pv: [], mate: null, book: false });
        return;
      }
      const quiet = moves.filter((move) => {
        const flags = moveFlags(move);
        return !(flags & (FLAG_CAPTURE | FLAG_EP)) && !position.board[moveTo(move)];
      });
      const calm = quiet.filter((move) => {
        const undo = position.makeMove(move);
        const givesCheck = position.inCheck();
        position.unmakeMove(move, undo);
        return !givesCheck;
      });
      const pool = calm.length ? calm : quiet.length ? quiet : moves;
      const move = pool[Math.floor(Math.random() * pool.length)];
      self.postMessage({ id, type: 'result', move, score: 0, depth: 0, nodes: 0, timeMs: 0, pv: [], mate: null, book: false });
      return;
    }

    if (data.command === 'search') {
      const bookSan = getBookMove(history);
      if (bookSan) {
        const move = parseSan(position, bookSan);
        if (move !== null) {
          self.postMessage({
            id,
            type: 'result',
            move,
            score: 0,
            depth: 0,
            nodes: 0,
            timeMs: 0,
            pv: [],
            mate: null,
            book: true,
          });
          return;
        }
      }
    }

    const result = searcher.search(position, {
      maxDepth: maxDepth ?? (data.command === 'analyze' ? 10 : config.maxDepth),
      timeMs: timeMs ?? (data.command === 'analyze' ? 1200 : config.timeMs),
      randomness: data.command === 'analyze' ? 0 : config.randomness,
      blunderChance: data.command === 'analyze' ? 0 : config.blunderChance,
      onInfo: (info) => self.postMessage({ id, type: 'info', ...info }),
    });

    self.postMessage({ id, type: 'result', ...result, book: false });
  } catch (error) {
    self.postMessage({ id, type: 'error', message: error.message });
  }
};
