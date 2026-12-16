import { Position } from '../engine/position.js';
import { parseSan } from '../engine/san.js';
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

    const config = LEVELS[level] || LEVELS.intermediate;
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
