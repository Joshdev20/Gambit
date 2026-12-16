const SETTINGS_KEY = 'gambit.settings.v1';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  board: 'walnut',
  coords: true,
  hints: true,
  sound: true,
  autoAnalyze: false,
  animations: true,
  level: 'beginner',
  timeControl: 'none',
  mode: 'practice',
  side: 'w',
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be unavailable in private browsing */
  }
}

export function readSetting(key) {
  return loadSettings()[key];
}

const GAME_KEY = 'gambit.game.v1';

export function loadSavedGame() {
  try {
    const raw = localStorage.getItem(GAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGame(state) {
  try {
    localStorage.setItem(GAME_KEY, JSON.stringify({ version: 1, savedAt: Date.now(), ...state }));
  } catch {
    /* storage may be unavailable in private browsing */
  }
}

export function clearSavedGame() {
  try {
    localStorage.removeItem(GAME_KEY);
  } catch {
    /* storage may be unavailable in private browsing */
  }
}
