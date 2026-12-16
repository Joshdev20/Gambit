export const LEVELS = {
  practice: {
    label: 'Gentle coach',
    rating: 400,
    description: 'Makes quiet, simple moves',
    maxDepth: 1,
    timeMs: 80,
    randomness: 0,
    blunderChance: 0,
    gentle: true,
  },
  beginner: {
    label: 'Beginner',
    rating: 600,
    description: 'Learning the pieces',
    maxDepth: 1,
    timeMs: 120,
    randomness: 180,
    blunderChance: 0.22,
  },
  casual: {
    label: 'Casual',
    rating: 1000,
    description: 'Plays on instinct',
    maxDepth: 2,
    timeMs: 250,
    randomness: 80,
  },
  intermediate: {
    label: 'Intermediate',
    rating: 1500,
    description: 'Solid club player',
    maxDepth: 4,
    timeMs: 650,
    randomness: 25,
  },
  advanced: {
    label: 'Advanced',
    rating: 1900,
    description: 'Deep tactics',
    maxDepth: 6,
    timeMs: 1300,
    randomness: 8,
  },
  master: {
    label: 'Master',
    rating: 2250,
    description: 'Tournament strength',
    maxDepth: 9,
    timeMs: 2400,
  },
};

export const LEVEL_KEYS = Object.keys(LEVELS);
