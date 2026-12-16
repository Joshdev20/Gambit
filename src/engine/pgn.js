import { START_FEN } from './constants.js';

const RESULT_TOKENS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

export function buildPgn(game, headers = {}) {
  const merged = {
    Event: 'Gambit Chess',
    Site: 'Gambit Chess',
    Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    Round: '-',
    White: 'Player',
    Black: 'Computer',
    Result: game.result || '*',
    ...headers,
  };
  if (game.startFen !== START_FEN) {
    merged.SetUp = '1';
    merged.FEN = game.startFen;
  }
  const tags = Object.entries(merged)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `[${key} "${String(value).replace(/"/g, '\\"')}"]`)
    .join('\n');

  const parts = [];
  game.history.forEach((entry, index) => {
    if (index % 2 === 0) parts.push(`${index / 2 + 1}.`);
    parts.push(entry.san);
  });
  parts.push(game.result || '*');

  const body = parts.join(' ').replace(/(\d+\.\s)/g, '$1');
  return `${tags}\n\n${wrap(body)}\n`;
}

function wrap(text, width = 80) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line.trim());
      line = word;
    } else {
      line += ' ' + word;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.join('\n');
}

export function parsePgn(text) {
  const headers = {};
  const headerRegex = /\[(\w+)\s+"([^"]*)"\]/g;
  let match;
  while ((match = headerRegex.exec(text))) headers[match[1]] = match[2];

  let movetext = text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\n]*/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\$\d+/g, ' ');

  const rawTokens = movetext
    .replace(/\d+\.(\.\.)?/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const resultToken = [...rawTokens].reverse().find((token) => RESULT_TOKENS.has(token));
  const tokens = rawTokens.filter((token) => !RESULT_TOKENS.has(token));

  return {
    headers,
    startFen: headers.SetUp === '1' && headers.FEN ? headers.FEN : START_FEN,
    moves: tokens,
    result: headers.Result || resultToken || '*',
  };
}
