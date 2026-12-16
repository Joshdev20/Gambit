const SETTINGS_KEY = 'gambit.settings.v1';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  board: 'walnut',
  coords: true,
  hints: true,
  sound: true,
  autoAnalyze: false,
  animations: true,
  level: 'intermediate',
  timeControl: '10+0',
  mode: 'ai',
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
