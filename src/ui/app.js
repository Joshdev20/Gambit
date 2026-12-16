import {
  START_FEN,
  WHITE,
  BLACK,
  QUEEN,
  ROOK,
  BISHOP,
  KNIGHT,
  FLAG_CAPTURE,
  FLAG_EP,
  FLAG_CASTLE,
  FLAG_PROMO,
  moveFrom,
  moveTo,
  movePromo,
  moveFlags,
  squareName,
  parseSquare,
  pieceType,
} from '../engine/constants.js';
import { Game, RESULTS } from '../engine/game.js';
import { Position } from '../engine/position.js';
import { generateLegalMoves } from '../engine/movegen.js';
import { moveToSan } from '../engine/san.js';
import { buildPgn, parsePgn } from '../engine/pgn.js';
import { LEVELS } from '../ai/levels.js';
import { BoardView } from './board-view.js';
import { EngineClient } from './engine-client.js';
import { GameClock, formatClock } from './clock.js';
import { SoundManager } from './sound.js';
import { toast, askPromotion, askConfirm, materialBalance } from './overlays.js';
import { loadSettings, saveSettings } from './storage.js';
import { pieceSvg } from './pieces.js';

const OPENINGS = [
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: 'Ruy López' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: 'Italian Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], name: 'Scotch Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: 'Petrov Defence' },
  { moves: ['e4', 'e5', 'f4'], name: "King's Gambit" },
  { moves: ['e4', 'e5'], name: 'Open Game' },
  { moves: ['e4', 'c5'], name: 'Sicilian Defence' },
  { moves: ['e4', 'e6'], name: 'French Defence' },
  { moves: ['e4', 'c6'], name: 'Caro-Kann Defence' },
  { moves: ['e4', 'd5'], name: 'Scandinavian Defence' },
  { moves: ['e4', 'Nf6'], name: 'Alekhine Defence' },
  { moves: ['d4', 'd5', 'c4'], name: "Queen's Gambit" },
  { moves: ['d4', 'd5', 'Bf4'], name: 'London System' },
  { moves: ['d4', 'Nf6', 'c4', 'g6'], name: "King's Indian Defence" },
  { moves: ['d4', 'Nf6', 'c4', 'e6'], name: 'Indian Defence' },
  { moves: ['d4', 'Nf6'], name: 'Indian Defence' },
  { moves: ['d4', 'd5'], name: 'Closed Game' },
  { moves: ['c4'], name: 'English Opening' },
  { moves: ['Nf3'], name: 'Réti Opening' },
  { moves: ['b3'], name: 'Nimzo-Larsen Attack' },
  { moves: ['g3'], name: 'Benko Opening' },
];

function detectOpening(history) {
  let best = null;
  for (const opening of OPENINGS) {
    const matches = opening.moves.every((san, index) => history[index]?.san === san);
    if (matches && (!best || opening.moves.length > best.moves.length)) best = opening;
  }
  return best?.name ?? null;
}

const TIME_CONTROLS = [
  { id: 'none', main: '∞', sub: 'No clock', base: 0, inc: 0 },
  { id: '3+2', main: '3 + 2', sub: 'Blitz', base: 180000, inc: 2000 },
  { id: '5+3', main: '5 + 3', sub: 'Blitz', base: 300000, inc: 3000 },
  { id: '10+0', main: '10 + 0', sub: 'Rapid', base: 600000, inc: 0 },
  { id: '15+10', main: '15 + 10', sub: 'Rapid', base: 900000, inc: 10000 },
  { id: '30+0', main: '30 + 0', sub: 'Classical', base: 1800000, inc: 0 },
];

const BOARD_THEMES = [
  { id: 'walnut', name: 'Walnut', light: '#eeddc1', dark: '#a97a52' },
  { id: 'emerald', name: 'Emerald', light: '#e8efdd', dark: '#6d9470' },
  { id: 'ocean', name: 'Ocean', light: '#e3edf6', dark: '#5f86a6' },
  { id: 'graphite', name: 'Graphite', light: '#d7dce5', dark: '#68748a' },
];

const TERMINATION_LABELS = {
  checkmate: 'checkmate',
  resignation: 'resignation',
  timeout: 'time forfeit',
  stalemate: 'stalemate',
  threefold: 'threefold repetition',
  'fifty-move': 'the fifty-move rule',
  'insufficient-material': 'insufficient material',
  imported: 'imported result',
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function uciToMove(position, uci) {
  if (!uci || uci.length < 4) return null;
  const from = parseSquare(uci.slice(0, 2));
  const to = parseSquare(uci.slice(2, 4));
  const promo = uci[4] ? { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT }[uci[4]] : 0;
  return (
    generateLegalMoves(position).find(
      (move) => moveFrom(move) === from && moveTo(move) === to && (!promo || movePromo(move) === promo),
    ) || null
  );
}

function pvToTokens(fen, pv = []) {
  const position = new Position(fen);
  const tokens = [];
  let moveNumber = position.fullmove;
  let turn = position.turn;
  let first = true;
  for (const uci of pv.slice(0, 12)) {
    const move = uciToMove(position, uci);
    if (move === null) break;
    const san = moveToSan(position, move);
    if (turn === WHITE) tokens.push({ kind: 'num', text: `${moveNumber}.` });
    tokens.push({ kind: 'san', text: san, first });
    first = false;
    position.makeMove(move);
    if (turn === BLACK) moveNumber++;
    turn = -turn;
  }
  return tokens;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(Math.round(value));
}

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatEval(score, mate) {
  if (mate !== null && mate !== undefined) return `${mate > 0 ? 'M' : '−M'}${Math.abs(mate)}`;
  const pawns = score / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}

export class GambitApp {
  constructor() {
    this.settings = loadSettings();
    this.sound = new SoundManager(this.settings.sound);
    this.elements = this.collectElements();
    this.boardView = new BoardView({
      board: this.elements.board,
      squares: this.elements.boardSquares,
      pieces: this.elements.boardPieces,
      overlay: this.elements.boardOverlay,
      flash: this.elements.boardFlash,
      rankCoords: this.elements.rankCoords,
      fileCoords: this.elements.fileCoords,
      onSquareClick: (sq) => this.handleSquareClick(sq),
      onSelect: (sq) => this.selectSquare(sq),
      onMove: (from, to) => this.tryMove(from, to),
    });
    this.boardView.mount();
    this.engine = new EngineClient({ onUnavailable: () => this.setEngineState('offline') });
    this.clock = new GameClock({
      onTick: (snapshot) => this.updateClocks(snapshot),
      onFlag: (color) => this.onClockFlag(color),
    });

    this.game = new Game();
    this.config = {
      mode: this.settings.mode,
      humanColor: 'w',
      level: this.settings.level,
      timeControl: this.settings.timeControl,
    };
    this.viewPly = null;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.flipped = false;
    this.hintMove = null;
    this.aiThinking = false;
    this.aiGeneration = 0;
    this.aiInfoDepth = 0;
    this.analysisGeneration = 0;
    this.analysisTimer = null;
    this.analysisEnabled = false;
    this.analysis = null;
    this.dialogOpen = false;
    this.cursorSq = 60;
    this.gameStartedAt = Date.now();
    this.newGameDraft = {
      mode: this.settings.mode,
      side: this.settings.side,
      level: this.settings.level,
      timeControl: this.settings.timeControl,
    };

    this.buildDialogOptions();
    this.bindEvents();
    this.applySettings();
    this.startNewGame(
      {
        mode: this.settings.mode,
        side: this.settings.side,
        level: this.settings.level,
        timeControl: this.settings.timeControl,
      },
      { silent: true },
    );
  }

  collectElements() {
    const id = (value) => document.getElementById(value);
    return {
      board: id('board'),
      boardSquares: id('boardSquares'),
      boardPieces: id('boardPieces'),
      boardOverlay: id('boardOverlay'),
      boardFlash: id('boardFlash'),
      rankCoords: id('rankCoords'),
      fileCoords: id('fileCoords'),
      statusTitle: id('statusTitle'),
      statusSub: id('statusSub'),
      statusOrb: id('statusOrb'),
      statusTag: id('statusTag'),
      plyCount: id('plyCount'),
      moveList: id('moveList'),
      moveListEmpty: id('moveListEmpty'),
      emptyHint: id('emptyHint'),
      reviewBanner: id('reviewBanner'),
      backToLive: id('backToLive'),
      whiteName: id('whiteName'),
      whiteSub: id('whiteSub'),
      whiteCaptured: id('whiteCaptured'),
      whiteClock: id('whiteClock'),
      whiteAvatar: id('whiteAvatar'),
      blackName: id('blackName'),
      blackSub: id('blackSub'),
      blackCaptured: id('blackCaptured'),
      blackClock: id('blackClock'),
      blackAvatar: id('blackAvatar'),
      evalRailFill: id('evalRailFill'),
      evalScore: id('evalScore'),
      evalDepth: id('evalDepth'),
      evalMeterFill: id('evalMeterFill'),
      statDepth: id('statDepth'),
      statNodes: id('statNodes'),
      statSpeed: id('statSpeed'),
      pvLine: id('pvLine'),
      enginePill: id('enginePill'),
      enginePillText: id('enginePillText'),
      analyzeToggle: id('analyzeToggle'),
      levelGrid: id('levelGrid'),
      timeGrid: id('timeGrid'),
      boardThemes: id('boardThemes'),
      newGameDialog: id('newGameDialog'),
      newGameForm: id('newGameForm'),
      aiSetup: id('aiSetup'),
      gameOverDialog: id('gameOverDialog'),
      resultIcon: id('resultIcon'),
      resultEyebrow: id('resultEyebrow'),
      resultTitle: id('resultTitle'),
      resultReason: id('resultReason'),
      resultMoves: id('resultMoves'),
      resultDuration: id('resultDuration'),
      settingsDialog: id('settingsDialog'),
      importDialog: id('importDialog'),
      importForm: id('importForm'),
      importText: id('importText'),
      importFile: id('importFile'),
      importHint: id('importHint'),
      chooseFileBtn: id('chooseFileBtn'),
      liveRegion: id('liveRegion'),
      settingCoords: id('settingCoords'),
      settingHints: id('settingHints'),
      settingSound: id('settingSound'),
      settingAutoAnalyze: id('settingAutoAnalyze'),
      settingAnimations: id('settingAnimations'),
      tabs: [...document.querySelectorAll('[data-tab]')],
      panels: [...document.querySelectorAll('[data-panel]')],
      dialogs: [...document.querySelectorAll('dialog')],
    };
  }

  buildDialogOptions() {
    this.elements.levelGrid.innerHTML = Object.entries(LEVELS)
      .map(
        ([key, level]) => `
        <button type="button" class="level-card" data-level="${key}" aria-pressed="false">
          <span class="level-name">${level.label}</span>
          <span class="level-rating">${level.rating}</span>
        </button>`,
      )
      .join('');
    this.elements.timeGrid.innerHTML = TIME_CONTROLS.map(
      (control) => `
        <button type="button" class="time-card" data-time="${control.id}" aria-pressed="false">
          <span class="time-main">${control.main}</span>
          <span class="time-sub">${control.sub}</span>
        </button>`,
    ).join('');
    this.elements.boardThemes.innerHTML = BOARD_THEMES.map(
      (theme) => `
        <button type="button" class="board-theme" data-board-theme="${theme.id}" aria-pressed="false">
          <span class="board-theme-swatch" style="--swatch-light:${theme.light};--swatch-dark:${theme.dark}">
            <span></span><span></span><span></span><span></span>
          </span>
          <span class="board-theme-name">${theme.name}</span>
        </button>`,
    ).join('');

    this.elements.levelGrid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-level]');
      if (!button) return;
      this.newGameDraft.level = button.dataset.level;
      this.syncNewGameForm();
    });
    this.elements.timeGrid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-time]');
      if (!button) return;
      this.newGameDraft.timeControl = button.dataset.time;
      this.syncNewGameForm();
    });
    this.elements.boardThemes.addEventListener('click', (event) => {
      const button = event.target.closest('[data-board-theme]');
      if (!button) return;
      this.settings.board = button.dataset.boardTheme;
      saveSettings(this.settings);
      this.applyBoardTheme();
      this.syncSettingsControls();
    });
  }

  bindEvents() {
    document.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (actionEl) this.handleAction(actionEl.dataset.action, event);
      const segment = event.target.closest('.segment');
      if (segment) this.handleSegment(segment);
      const nav = event.target.closest('[data-nav]');
      if (nav) this.handleNav(nav.dataset.nav);
      const tab = event.target.closest('[data-tab]');
      if (tab) this.switchTab(tab.dataset.tab);
      const close = event.target.closest('[data-close]');
      if (close) close.closest('dialog')?.close();
      const move = event.target.closest('[data-ply]');
      if (move) this.goToPly(Number(move.dataset.ply));
    });

    this.elements.newGameForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const draft = { ...this.newGameDraft };
      this.elements.newGameDialog.close();
      this.startNewGame(draft);
    });
    this.elements.importForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.handleImport();
    });
    this.elements.chooseFileBtn.addEventListener('click', () => this.elements.importFile.click());
    this.elements.importFile.addEventListener('change', async () => {
      const file = this.elements.importFile.files?.[0];
      if (!file) return;
      this.elements.importText.value = await file.text();
      this.elements.importHint.textContent = `Loaded ${file.name}`;
    });

    this.elements.settingCoords.addEventListener('change', () => {
      this.settings.coords = this.elements.settingCoords.checked;
      saveSettings(this.settings);
      this.renderBoard({ animate: false });
    });
    this.elements.settingHints.addEventListener('change', () => {
      this.settings.hints = this.elements.settingHints.checked;
      saveSettings(this.settings);
      this.renderBoard({ animate: false });
    });
    this.elements.settingSound.addEventListener('change', () => {
      this.settings.sound = this.elements.settingSound.checked;
      this.sound.setEnabled(this.settings.sound);
      saveSettings(this.settings);
      if (this.settings.sound) this.sound.play('notify');
    });
    this.elements.settingAutoAnalyze.addEventListener('change', () => {
      this.settings.autoAnalyze = this.elements.settingAutoAnalyze.checked;
      saveSettings(this.settings);
      if (this.settings.autoAnalyze) this.scheduleAnalysis(100);
    });
    this.elements.settingAnimations.addEventListener('change', () => {
      this.settings.animations = this.elements.settingAnimations.checked;
      saveSettings(this.settings);
    });

    this.elements.backToLive.addEventListener('click', () => this.goToPly(this.game.history.length));
    this.elements.board.addEventListener('keydown', (event) => this.handleBoardKey(event));
    window.addEventListener('keydown', (event) => this.handleWindowKey(event));
    document.addEventListener('pointerdown', () => this.sound.unlock(), { once: true });

    for (const dialog of this.elements.dialogs) {
      dialog.addEventListener('close', () => this.handleDialogClose());
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clock.pause();
      else if (this.viewPly === null && !this.dialogOpen && this.game.result === RESULTS.ONGOING) {
        this.clock.resume();
      }
    });

    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener?.('change', () => {
      if (this.settings.theme === 'system') this.applyTheme();
    });
    window.addEventListener('beforeunload', () => this.engine.destroy());
  }

  applySettings() {
    this.applyTheme();
    this.applyBoardTheme();
    this.sound.setEnabled(this.settings.sound);
    this.elements.settingCoords.checked = this.settings.coords;
    this.elements.settingHints.checked = this.settings.hints;
    this.elements.settingSound.checked = this.settings.sound;
    this.elements.settingAutoAnalyze.checked = this.settings.autoAnalyze;
    this.elements.settingAnimations.checked = this.settings.animations;
    this.syncSettingsControls();
    this.updateAnalysisToggle();
  }

  applyTheme() {
    const resolved =
      this.settings.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : this.settings.theme;
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#08090d' : '#f2f0eb');
    this.syncSettingsControls();
  }

  applyBoardTheme() {
    document.documentElement.dataset.board = this.settings.board;
  }

  syncSettingsControls() {
    const themeGroup = document.querySelector('[data-segmented="theme"]');
    if (themeGroup) {
      for (const button of themeGroup.querySelectorAll('.segment')) {
        button.classList.toggle('is-active', button.dataset.value === this.settings.theme);
      }
    }
    for (const button of this.elements.boardThemes.querySelectorAll('[data-board-theme]')) {
      const active = button.dataset.boardTheme === this.settings.board;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  openNewGameDialog() {
    this.newGameDraft = {
      mode: this.config.mode,
      side: this.config.mode === 'ai' ? this.config.humanColor : 'w',
      level: this.config.level,
      timeControl: this.config.timeControl,
    };
    this.syncNewGameForm();
    this.showDialog(this.elements.newGameDialog);
  }

  syncNewGameForm() {
    const draft = this.newGameDraft;
    const setSegments = (name, value) => {
      const group = document.querySelector(`[data-segmented="${name}"]`);
      if (!group) return;
      for (const button of group.querySelectorAll('.segment')) {
        button.classList.toggle('is-active', button.dataset.value === value);
      }
    };
    setSegments('mode', draft.mode);
    setSegments('side', draft.side);
    for (const button of this.elements.levelGrid.querySelectorAll('[data-level]')) {
      const active = button.dataset.level === draft.level;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    for (const button of this.elements.timeGrid.querySelectorAll('[data-time]')) {
      const active = button.dataset.time === draft.timeControl;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    this.elements.aiSetup.classList.toggle('is-hidden', draft.mode !== 'ai');
  }

  handleSegment(segment) {
    const group = segment.closest('[data-segmented]');
    if (!group) return;
    const name = group.dataset.segmented;
    const value = segment.dataset.value;
    for (const button of group.querySelectorAll('.segment')) {
      button.classList.toggle('is-active', button === segment);
    }
    if (name === 'mode') {
      this.newGameDraft.mode = value;
      this.syncNewGameForm();
    } else if (name === 'side') {
      this.newGameDraft.side = value;
      this.syncNewGameForm();
    } else if (name === 'theme') {
      this.settings.theme = value;
      saveSettings(this.settings);
      this.applyTheme();
    }
  }

  startNewGame(config, { silent = false } = {}) {
    let side = config.humanColor ?? config.side ?? 'w';
    if (side === 'random') side = Math.random() < 0.5 ? 'w' : 'b';
    this.config = {
      mode: config.mode === 'local' ? 'local' : 'ai',
      humanColor: side === 'b' ? 'b' : 'w',
      level: config.level || 'intermediate',
      timeControl: config.timeControl || '10+0',
    };
    this.settings.mode = this.config.mode;
    this.settings.side = side;
    this.settings.level = this.config.level;
    this.settings.timeControl = this.config.timeControl;
    saveSettings(this.settings);

    this.aiGeneration++;
    this.analysisGeneration++;
    this.aiThinking = false;
    this.aiInfoDepth = 0;
    this.game = new Game();
    this.viewPly = null;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.hintMove = null;
    this.analysis = null;
    this.analysisEnabled = this.settings.autoAnalyze;
    this.gameStartedAt = Date.now();
    this.cursorSq = this.config.mode === 'ai' && this.config.humanColor === 'b' ? 4 : 60;
    this.flipped = this.config.mode === 'ai' && this.config.humanColor === 'b';
    this.boardView.setFlipped(this.flipped);

    if (this.elements.gameOverDialog.open) this.elements.gameOverDialog.close();

    const timeControl = TIME_CONTROLS.find((item) => item.id === this.config.timeControl) || TIME_CONTROLS[3];
    this.clock.configure(timeControl.base, timeControl.inc);
    this.clock.setActive('w');

    this.updatePlayerMeta();
    this.updateAnalysisToggle();
    this.resetAnalysisUi();
    this.setEngineState(this.engine.available ? 'ready' : 'offline');
    this.renderAll({ animate: false });

    if (!silent) {
      const description =
        this.config.mode === 'ai'
          ? `You are ${this.config.humanColor === 'w' ? 'White' : 'Black'} vs ${LEVELS[this.config.level].label}`
          : 'Two players · local game';
      toast(`New game · ${description}`, { type: 'success' });
    }
    this.announce(
      `New game. ${
        this.config.mode === 'ai'
          ? `You are ${this.config.humanColor === 'w' ? 'White' : 'Black'}.`
          : 'Two players.'
      }`,
    );
    if (this.settings.autoAnalyze) this.scheduleAnalysis(500);
    this.maybeTriggerAI();
  }

  updatePlayerMeta() {
    const isAI = this.config.mode === 'ai';
    const human = this.config.humanColor;
    const level = LEVELS[this.config.level];
    const whiteEngine = isAI && human === 'b';
    const blackEngine = isAI && human === 'w';
    this.elements.whiteName.textContent = whiteEngine ? 'Gambit Engine' : isAI ? 'You' : 'Player 1';
    this.elements.blackName.textContent = blackEngine ? 'Gambit Engine' : isAI ? 'You' : 'Player 2';
    this.elements.whiteSub.textContent = whiteEngine
      ? `${level.label} · ${level.rating}`
      : isAI
        ? 'White · Human'
        : 'White';
    this.elements.blackSub.textContent = blackEngine
      ? `${level.label} · ${level.rating}`
      : isAI
        ? 'Black · Human'
        : 'Black';
    this.elements.whiteAvatar.innerHTML = `<svg class="icon"><use href="#i-${whiteEngine ? 'robot' : 'user'}"></use></svg>`;
    this.elements.blackAvatar.innerHTML = `<svg class="icon"><use href="#i-${blackEngine ? 'robot' : 'user'}"></use></svg>`;
  }

  getViewPosition() {
    if (this.viewPly === null) return this.game.position;
    if (this.viewPly <= 0) return new Position(this.game.startFen);
    const nextEntry = this.game.history[this.viewPly];
    return new Position(nextEntry ? nextEntry.fenBefore : this.game.fen);
  }

  getViewLastMove() {
    if (this.viewPly === null) return this.game.lastMove;
    if (this.viewPly <= 0) return null;
    return this.game.history[this.viewPly - 1]?.move ?? null;
  }

  get humanSide() {
    return this.config.humanColor === 'w' ? WHITE : BLACK;
  }

  get turnSide() {
    return this.game.turn === WHITE ? 'w' : 'b';
  }

  isInteractive() {
    if (this.viewPly !== null || this.dialogOpen || this.aiThinking) return false;
    if (this.game.result !== RESULTS.ONGOING) return false;
    if (this.config.mode === 'local') return true;
    return this.game.turn === this.humanSide;
  }

  renderAll({ animate = true } = {}) {
    this.renderBoard({ animate });
    this.renderMoveList();
    this.renderCaptured();
    this.updateStatus();
    this.updateNav();
    this.updateClocks();
    this.updateReviewBanner();
  }

  renderBoard({ animate = true } = {}) {
    document.querySelector('.board-column')?.classList.toggle('is-flipped', this.flipped);
    const position = this.getViewPosition();
    const reviewing = this.viewPly !== null;
    const checkSq = position.inCheck(position.turn) ? position.kingSquare(position.turn) : -1;
    this.boardView.render({
      position,
      lastMove: this.getViewLastMove(),
      selectedSq: reviewing ? -1 : this.selectedSq,
      legalMoves: reviewing ? [] : this.legalForSelected,
      checkSq,
      hintMove: reviewing ? null : this.hintMove,
      cursorSq: this.cursorSq,
      interactive: this.isInteractive(),
      reviewing,
      thinking: this.aiThinking,
      coords: this.settings.coords,
      showHints: this.settings.hints,
      animate: animate && this.settings.animations,
    });
  }

  renderMoveList() {
    const history = this.game.history;
    const currentPly = this.viewPly === null ? history.length : this.viewPly;
    let html = '';
    for (let index = 0; index < history.length; index += 2) {
      const whiteEntry = history[index];
      const blackEntry = history[index + 1];
      const whitePly = index + 1;
      const blackPly = index + 2;
      html += `<div class="move-row" role="listitem">
        <span class="move-num">${index / 2 + 1}.</span>
        <button type="button" class="move-btn${currentPly === whitePly ? ' is-current' : ''}${history.length === whitePly ? ' is-latest' : ''}" data-ply="${whitePly}">${whiteEntry.san}</button>`;
      if (blackEntry) {
        html += `<button type="button" class="move-btn${currentPly === blackPly ? ' is-current' : ''}${history.length === blackPly ? ' is-latest' : ''}" data-ply="${blackPly}">${blackEntry.san}</button>`;
      } else {
        html += '<span class="move-btn is-empty"></span>';
      }
      html += '</div>';
    }
    this.elements.moveList.innerHTML = html;
    this.elements.moveListEmpty.classList.toggle('hidden', history.length > 0);
    if (!history.length) {
      this.elements.emptyHint.textContent = this.game.turn === WHITE ? 'White to move' : 'Black to move';
    }

    const active = this.elements.moveList.querySelector('.move-btn.is-current');
    if (active) {
      const listRect = this.elements.moveList.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      if (activeRect.top < listRect.top || activeRect.bottom > listRect.bottom) {
        this.elements.moveList.scrollTop += activeRect.top - listRect.top - listRect.height / 2;
      }
    }
    if (this.viewPly === null) {
      if (history.length) {
        const moves = Math.ceil(history.length / 2);
        const opening = detectOpening(history);
        this.elements.plyCount.textContent = `${moves} move${moves === 1 ? '' : 's'}${opening ? ` · ${opening}` : ' played'}`;
      } else {
        this.elements.plyCount.textContent =
          this.game.startFen === START_FEN ? 'Start position' : 'Imported position';
      }
    } else {
      this.elements.plyCount.textContent = `Move ${this.viewPly} of ${history.length}`;
    }
  }

  renderCaptured() {
    const position = this.getViewPosition();
    const startCounts = { w: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, b: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
    const typeByLetter = { P: 1, N: 2, B: 3, R: 4, Q: 5 };
    for (const char of this.game.startFen.split(' ')[0]) {
      if (!typeByLetter[char.toUpperCase()]) continue;
      startCounts[char === char.toUpperCase() ? 'w' : 'b'][typeByLetter[char.toUpperCase()]]++;
    }
    const onBoard = { w: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, b: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
    for (let sq = 0; sq < 64; sq++) {
      const piece = position.board[sq];
      if (!piece) continue;
      const type = pieceType(piece);
      if (type === 6) continue;
      onBoard[piece > 0 ? 'w' : 'b'][type]++;
    }
    const order = [5, 4, 3, 2, 1];
    const lost = { w: [], b: [] };
    for (const type of order) {
      for (let i = 0; i < Math.max(0, startCounts.w[type] - onBoard.w[type]); i++) lost.w.push(type);
      for (let i = 0; i < Math.max(0, startCounts.b[type] - onBoard.b[type]); i++) lost.b.push(type);
    }
    const renderLost = (types, color) =>
      types
        .map(
          (type) =>
            `<span class="cap-piece" title="${['', 'pawn', 'knight', 'bishop', 'rook', 'queen'][type]}">${pieceSvg(
              color * type,
            )}</span>`,
        )
        .join('');
    const balance = materialBalance(position);
    const whiteAdvantage = Math.round(balance / 100);
    this.elements.whiteCaptured.innerHTML =
      renderLost(lost.b, -1) + (whiteAdvantage > 0 ? `<span class="material-diff">+${whiteAdvantage}</span>` : '');
    this.elements.blackCaptured.innerHTML =
      renderLost(lost.w, 1) + (whiteAdvantage < 0 ? `<span class="material-diff">+${Math.abs(whiteAdvantage)}</span>` : '');
  }

  updateStatus() {
    const reviewing = this.viewPly !== null;
    const over = this.game.result !== RESULTS.ONGOING;
    const turn = this.game.turn;
    const turnName = turn === WHITE ? 'White' : 'Black';
    const level = LEVELS[this.config.level];
    this.elements.statusOrb.className = 'status-orb';
    this.elements.statusTag.className = 'status-tag';

    if (reviewing) {
      this.elements.statusTitle.textContent = 'Reviewing position';
      this.elements.statusSub.textContent = `Move ${this.viewPly} of ${this.game.history.length}`;
      this.elements.statusTag.textContent = 'Review';
    } else if (over) {
      const view = this.resultView();
      this.elements.statusTitle.textContent = view.title;
      this.elements.statusSub.textContent = view.subtitle;
      this.elements.statusOrb.classList.add('is-over');
      this.elements.statusTag.textContent = 'Final';
    } else if (this.aiThinking) {
      this.elements.statusTitle.textContent = 'Engine is thinking';
      this.elements.statusSub.textContent = `${level.label}${this.aiInfoDepth ? ` · depth ${this.aiInfoDepth}` : ''}`;
      this.elements.statusOrb.classList.add('is-thinking');
      this.elements.statusTag.classList.add('is-live');
      this.elements.statusTag.textContent = 'Live';
    } else {
      const check = this.game.position.inCheck(turn);
      const title =
        this.config.mode === 'ai'
          ? turn === this.humanSide
            ? 'Your move'
            : 'Engine to move'
          : `${turnName} to move`;
      this.elements.statusTitle.textContent = check ? `${turnName} is in check` : title;
      const opening = detectOpening(this.game.history);
      this.elements.statusSub.textContent = `Move ${this.game.position.fullmove} · ${turnName}${
        opening ? ` · ${opening}` : ''
      }`;
      if (check) this.elements.statusOrb.classList.add('is-check');
      this.elements.statusTag.classList.add('is-live');
      this.elements.statusTag.textContent = 'Live';
    }

    const whiteActive = !reviewing && !over && turn === WHITE;
    const blackActive = !reviewing && !over && turn === BLACK;
    document.querySelector('[data-player="w"]').classList.toggle('is-active', whiteActive);
    document.querySelector('[data-player="b"]').classList.toggle('is-active', blackActive);
  }

  updateNav() {
    const length = this.game.history.length;
    const current = this.viewPly === null ? length : this.viewPly;
    for (const button of document.querySelectorAll('[data-nav]')) {
      const nav = button.dataset.nav;
      const disabled = nav === 'first' || nav === 'prev' ? current <= 0 : current >= length;
      button.disabled = disabled;
    }
  }

  updateReviewBanner() {
    this.elements.reviewBanner.classList.toggle('is-visible', this.viewPly !== null);
  }

  updateClocks(snapshot = this.clock.snapshot()) {
    const over = this.game.result !== RESULTS.ONGOING;
    for (const color of ['w', 'b']) {
      const el = color === 'w' ? this.elements.whiteClock : this.elements.blackClock;
      el.textContent = formatClock(snapshot.remaining[color], snapshot.enabled);
      el.classList.toggle('is-low', snapshot.enabled && snapshot.remaining[color] <= 20000);
      el.classList.toggle('is-off', !snapshot.enabled);
    }
    if (this.viewPly !== null || over) {
      document.querySelector('[data-player="w"]').classList.remove('is-active');
      document.querySelector('[data-player="b"]').classList.remove('is-active');
    }
  }

  updateEnginePill(state, info) {
    if (!this.elements.enginePill) return;
    this.elements.enginePill.classList.remove('is-thinking', 'is-offline');
    if (state === 'thinking') {
      this.elements.enginePill.classList.add('is-thinking');
      this.elements.enginePillText.textContent = info?.depth ? `Thinking · depth ${info.depth}` : 'Thinking…';
    } else if (state === 'offline') {
      this.elements.enginePill.classList.add('is-offline');
      this.elements.enginePillText.textContent = 'Engine offline';
    } else {
      this.elements.enginePillText.textContent = 'Engine ready';
    }
  }

  setEngineState(state) {
    this.updateEnginePill(state);
  }

  announce(message) {
    if (!this.elements.liveRegion) return;
    this.elements.liveRegion.textContent = '';
    setTimeout(() => {
      this.elements.liveRegion.textContent = message;
    }, 30);
  }

  announceSquare(sq) {
    const piece = this.game.position.board[sq];
    const label = piece
      ? `${piece > 0 ? 'White' : 'Black'} ${['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'][pieceType(piece)]}`
      : 'empty';
    this.announce(`${squareName(sq)}, ${label}`);
  }

  handleSquareClick(sq) {
    if (!this.isInteractive()) return;
    const position = this.game.position;
    const piece = position.board[sq];
    this.cursorSq = sq;
    if (this.selectedSq >= 0) {
      const target = this.legalForSelected.find((move) => moveTo(move) === sq);
      if (target) {
        this.tryMove(this.selectedSq, sq);
        return;
      }
      if (piece && (piece > 0 ? WHITE : BLACK) === position.turn) {
        this.selectSquare(sq);
        return;
      }
      this.clearSelection();
      return;
    }
    if (piece && (piece > 0 ? WHITE : BLACK) === position.turn) this.selectSquare(sq);
  }

  selectSquare(sq) {
    this.selectedSq = sq;
    this.cursorSq = sq;
    this.hintMove = null;
    this.legalForSelected = this.game.legalMoves().filter((move) => moveFrom(move) === sq);
    this.renderBoard({ animate: false });
  }

  clearSelection() {
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.renderBoard({ animate: false });
  }

  async tryMove(from, to) {
    if (!this.isInteractive()) return;
    const position = this.game.position;
    const candidates = this.game.legalMoves().filter((move) => moveFrom(move) === from && moveTo(move) === to);
    if (!candidates.length) {
      this.clearSelection();
      this.sound.play('illegal');
      return;
    }
    if (candidates.length > 1 && candidates.some((move) => moveFlags(move) & FLAG_PROMO)) {
      const fenBefore = this.game.fen;
      this.handleDialogOpen();
      const choice = await askPromotion(position.turn);
      if (this.game.fen !== fenBefore) return;
      if (!choice) {
        this.clearSelection();
        return;
      }
      const chosen = candidates.find((move) => movePromo(move) === choice) || candidates[0];
      this.commitMove(chosen);
      return;
    }
    this.commitMove(candidates[0]);
  }

  commitMove(move) {
    if (this.game.result !== RESULTS.ONGOING) return;
    const mover = this.game.turn;
    const position = this.game.position;
    const isCapture =
      Boolean(moveFlags(move) & (FLAG_CAPTURE | FLAG_EP)) || Boolean(position.board[moveTo(move)]);
    const moverSide = mover === WHITE ? 'w' : 'b';
    this.clock.ensureStarted(moverSide);
    const entry = this.game.makeMove(move);
    if (!entry) return;
    this.clock.press(moverSide, this.game.turn === WHITE ? 'w' : 'b');

    this.viewPly = null;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.hintMove = null;
    this.cursorSq = moveTo(move);
    this.renderAll({ animate: true });

    if (this.game.result !== RESULTS.ONGOING) {
      this.sound.play('gameEnd');
      this.handleGameOver();
      return;
    }
    const check = this.game.position.inCheck(this.game.turn);
    if (check) {
      this.sound.play('check');
      this.boardView.flash('check');
    } else if (moveFlags(move) & FLAG_CASTLE) {
      this.sound.play('castle');
    } else if (moveFlags(move) & FLAG_PROMO) {
      this.sound.play('promote');
    } else if (isCapture) {
      this.sound.play('capture');
    } else {
      this.sound.play('move');
    }
    const nextName = this.game.turn === WHITE ? 'White' : 'Black';
    this.announce(
      `${mover === WHITE ? 'White' : 'Black'} played ${entry.san}. ${nextName} to move${check ? ', check' : ''}.`,
    );
    this.maybeTriggerAI();
    this.scheduleAnalysis();
  }

  maybeTriggerAI() {
    if (this.config.mode !== 'ai') return;
    if (this.game.result !== RESULTS.ONGOING) return;
    if (this.game.turn === this.humanSide) return;
    if (this.viewPly !== null || this.dialogOpen || this.aiThinking) return;
    this.runAIMove();
  }

  async runAIMove() {
    const generation = ++this.aiGeneration;
    this.aiThinking = true;
    this.aiInfoDepth = 0;
    this.updateEnginePill('thinking');
    this.updateStatus();
    this.renderBoard({ animate: false });
    const aiSide = this.game.turn === WHITE ? 'w' : 'b';
    this.clock.ensureStarted(aiSide);

    const level = LEVELS[this.config.level];
    const remaining = this.clock.remaining[aiSide];
    const timeMs = this.clock.enabled ? Math.max(150, Math.min(level.timeMs, remaining - 250)) : level.timeMs;
    const started = performance.now();

    try {
      const result = await this.engine.search(
        {
          fen: this.game.fen,
          level: this.config.level,
          history: this.game.history.map((entry) => entry.san),
          timeMs,
        },
        {
          onInfo: (info) => {
            if (generation !== this.aiGeneration) return;
            this.aiInfoDepth = info.depth;
            this.updateEnginePill('thinking', info);
            this.updateStatus();
          },
        },
      );
      if (generation !== this.aiGeneration) return;
      const elapsed = performance.now() - started;
      if (elapsed < 320) await wait(320 - elapsed);
      if (generation !== this.aiGeneration) return;

      this.aiThinking = false;
      this.updateEnginePill('ready');
      const legal = this.game.legalMoves();
      if (result && legal.includes(result.move)) {
        this.commitMove(result.move);
      } else if (legal.length) {
        this.commitMove(legal[Math.floor(Math.random() * legal.length)]);
      }
    } catch (error) {
      if (generation !== this.aiGeneration) return;
      this.aiThinking = false;
      this.updateEnginePill('offline');
      toast('Engine unavailable — playing a random move.', { type: 'error' });
      const legal = this.game.legalMoves();
      if (legal.length) this.commitMove(legal[Math.floor(Math.random() * legal.length)]);
    }
  }

  async handleHint() {
    if (!this.isInteractive() || this.aiThinking) return;
    this.updateEnginePill('thinking');
    try {
      const result = await this.engine.analyze({ fen: this.game.fen, maxDepth: 8, timeMs: 900 });
      if (!result || !result.move) {
        toast('No hint available in this position.', { type: 'info' });
        return;
      }
      this.hintMove = result.move;
      this.renderBoard({ animate: false });
      this.sound.play('notify');
      const san = moveToSan(this.game.position, result.move);
      toast(`Engine suggests ${san}`, { type: 'info' });
    } catch {
      toast('Hint unavailable.', { type: 'error' });
    } finally {
      this.updateEnginePill('ready');
    }
  }

  toggleAnalysis() {
    this.analysisEnabled = !this.analysisEnabled;
    this.updateAnalysisToggle();
    if (this.analysisEnabled) {
      this.switchTab('analysis');
      this.runAnalysis();
    }
  }

  updateAnalysisToggle() {
    this.elements.analyzeToggle.classList.toggle('is-active', this.analysisEnabled);
    this.elements.analyzeToggle.setAttribute('aria-pressed', this.analysisEnabled ? 'true' : 'false');
  }

  scheduleAnalysis(delay = 280) {
    clearTimeout(this.analysisTimer);
    if (!this.settings.autoAnalyze && !this.analysisEnabled) return;
    this.analysisTimer = setTimeout(() => this.runAnalysis(), delay);
  }

  async runAnalysis() {
    if (this.aiThinking || !this.engine.available) return;
    const position = this.getViewPosition();
    const fen = position.fen;
    const turn = position.turn;
    const generation = ++this.analysisGeneration;
    this.elements.evalDepth.textContent = 'Analyzing…';
    try {
      const result = await this.engine.analyze(
        { fen, maxDepth: 10, timeMs: 1300 },
        {
          onInfo: (info) => {
            if (generation !== this.analysisGeneration) return;
            if (this.getViewPosition().fen !== fen) return;
            this.applyAnalysis(info, turn, fen);
          },
        },
      );
      if (generation !== this.analysisGeneration) return;
      if (this.getViewPosition().fen !== fen) return;
      if (result) this.applyAnalysis(result, turn, fen);
      else this.elements.evalDepth.textContent = 'Final position';
    } catch {
      if (generation === this.analysisGeneration) this.elements.evalDepth.textContent = 'Unavailable';
    }
  }

  applyAnalysis(info, turn, fen) {
    const whiteScore = turn === WHITE ? info.score : -info.score;
    const mate = info.mate ?? null;
    const displayMate = mate === null ? null : turn === WHITE ? mate : -mate;
    this.analysis = { fen, whiteScore, mate: displayMate, depth: info.depth, nodes: info.nodes, pv: info.pv };
    this.renderEvaluation(whiteScore, displayMate, info);
    if (info.pv?.length) this.renderPv(fen, info.pv);
  }

  renderEvaluation(whiteScore, mate, info = {}) {
    this.elements.evalScore.textContent = formatEval(whiteScore, mate);
    this.elements.evalScore.className = 'eval-score';
    if (mate !== null) this.elements.evalScore.classList.add('is-mate');
    else if (whiteScore > 25) this.elements.evalScore.classList.add('is-positive');
    else if (whiteScore < -25) this.elements.evalScore.classList.add('is-negative');

    let probability;
    if (mate !== null) probability = mate > 0 ? 1 : 0;
    else probability = 1 / (1 + Math.exp(-clamp(whiteScore, -1500, 1500) / 380));
    const percent = clamp(probability * 100, 0, 100);
    this.elements.evalMeterFill.style.left = `${percent}%`;
    this.elements.evalRailFill.style.height = `${percent}%`;

    this.elements.evalDepth.textContent = info.depth ? `Depth ${info.depth}` : 'Analyzing…';
    this.elements.statDepth.textContent = info.depth ? String(info.depth) : '—';
    this.elements.statNodes.textContent = info.nodes ? formatNumber(info.nodes) : '—';
    const nps = info.nodes && info.timeMs ? info.nodes / (info.timeMs / 1000) : 0;
    this.elements.statSpeed.textContent = nps ? `${formatNumber(nps)}/s` : '—';
  }

  renderPv(fen, pv) {
    const tokens = pvToTokens(fen, pv);
    if (!tokens.length) return;
    this.elements.pvLine.innerHTML = tokens
      .map((token) =>
        token.kind === 'num'
          ? `<span class="pv-num">${token.text}</span>`
          : `<span class="pv-move${token.first ? ' is-best' : ''}">${token.text}</span>`,
      )
      .join(' ');
  }

  resetAnalysisUi() {
    this.elements.evalScore.textContent = '+0.0';
    this.elements.evalScore.className = 'eval-score';
    this.elements.evalDepth.textContent = 'Idle';
    this.elements.evalMeterFill.style.left = '50%';
    this.elements.evalRailFill.style.height = '50%';
    this.elements.statDepth.textContent = '—';
    this.elements.statNodes.textContent = '—';
    this.elements.statSpeed.textContent = '—';
    this.elements.pvLine.textContent = 'Run the engine to see the strongest continuation.';
  }

  handleGameOver() {
    this.aiGeneration++;
    this.aiThinking = false;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.hintMove = null;
    this.clock.stop();
    this.updateEnginePill('ready');
    this.renderAll({ animate: true });
    this.sound.play('gameEnd');
    const view = this.resultView();
    this.announce(`${view.title}. ${view.subtitle}.`);
    const finishedGame = this.game;
    setTimeout(() => {
      if (this.game !== finishedGame) return;
      this.showGameOverDialog();
    }, 450);
  }

  resultView() {
    const result = this.game.result;
    const draw = result === RESULTS.DRAW;
    const winner = result === RESULTS.WHITE_WIN ? 'w' : result === RESULTS.BLACK_WIN ? 'b' : null;
    const winnerName = winner === 'w' ? 'White' : 'Black';
    const reason = TERMINATION_LABELS[this.game.termination] || 'game over';
    if (draw) {
      const label = reason.charAt(0).toUpperCase() + reason.slice(1);
      return { eyebrow: 'Drawn game', title: 'Draw', subtitle: label, icon: 'i-board' };
    }
    if (this.config.mode === 'ai') {
      const humanWon = winner === this.config.humanColor;
      return {
        eyebrow: humanWon ? 'Victory' : 'Defeat',
        title: humanWon ? 'You win' : 'Engine wins',
        subtitle: `by ${reason}`,
        icon: humanWon ? 'i-trophy' : 'i-flag',
      };
    }
    return {
      eyebrow: 'Game over',
      title: `${winnerName} wins`,
      subtitle: `by ${reason}`,
      icon: 'i-trophy',
    };
  }

  showGameOverDialog() {
    if (document.querySelector('dialog[open]')) return;
    const view = this.resultView();
    this.elements.resultEyebrow.textContent = view.eyebrow;
    this.elements.resultTitle.textContent = view.title;
    this.elements.resultReason.textContent = view.subtitle;
    this.elements.resultIcon.innerHTML = `<svg class="icon"><use href="#${view.icon}"></use></svg>`;
    this.elements.resultMoves.textContent = String(Math.ceil(this.game.history.length / 2));
    this.elements.resultDuration.textContent = formatDuration(Date.now() - this.gameStartedAt);
    this.showDialog(this.elements.gameOverDialog);
  }

  onClockFlag(color) {
    if (this.game.result !== RESULTS.ONGOING) return;
    const result = color === 'w' ? RESULTS.BLACK_WIN : RESULTS.WHITE_WIN;
    this.game.finish(result, 'timeout');
    this.handleGameOver();
  }

  handleUndo() {
    if (!this.game.history.length) return;
    if (this.aiThinking) {
      this.aiGeneration++;
      this.aiThinking = false;
      this.updateEnginePill('ready');
    }
    if (this.elements.gameOverDialog.open) this.elements.gameOverDialog.close();
    this.clock.pause();
    this.game.undo();
    if (this.config.mode === 'ai' && this.game.history.length && this.game.turn !== this.humanSide) {
      this.game.undo();
    }
    this.viewPly = null;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.hintMove = null;
    this.analysis = null;
    this.clock.setActive(this.turnSide);
    if (this.clock.started && !this.clock.flagged) this.clock.resume();
    this.resetAnalysisUi();
    this.renderAll({ animate: false });
    this.sound.play('move');
    toast('Move undone', { type: 'info' });
    this.announce('Move undone.');
    this.maybeTriggerAI();
    this.scheduleAnalysis(200);
  }

  async handleResign() {
    if (this.game.result !== RESULTS.ONGOING) return;
    this.handleDialogOpen();
    const confirmed = await askConfirm({
      title: 'Resign game?',
      text: 'Your opponent will be awarded the win. This cannot be undone.',
      confirmLabel: 'Resign',
      danger: true,
    });
    if (!confirmed) return;
    const loser = this.config.mode === 'ai' ? this.config.humanColor : this.game.turn === WHITE ? 'w' : 'b';
    const result = loser === 'w' ? RESULTS.BLACK_WIN : RESULTS.WHITE_WIN;
    this.game.finish(result, 'resignation');
    this.handleGameOver();
  }

  handleFlip() {
    this.flipped = !this.flipped;
    this.boardView.setFlipped(this.flipped);
    this.renderBoard({ animate: true });
  }

  goToPly(ply) {
    const length = this.game.history.length;
    const target = clamp(ply, 0, length);
    this.viewPly = target === length ? null : target;
    this.selectedSq = -1;
    this.legalForSelected = [];
    this.hintMove = null;
    if (this.viewPly === null) {
      if (this.game.result === RESULTS.ONGOING) this.clock.resume();
      this.maybeTriggerAI();
      this.scheduleAnalysis(200);
    } else {
      this.clock.pause();
      this.scheduleAnalysis(200);
    }
    this.renderAll({ animate: false });
  }

  handleNav(nav) {
    const length = this.game.history.length;
    const current = this.viewPly === null ? length : this.viewPly;
    if (nav === 'first') this.goToPly(0);
    else if (nav === 'prev') this.goToPly(current - 1);
    else if (nav === 'next') this.goToPly(current + 1);
    else if (nav === 'last') this.goToPly(length);
  }

  switchTab(name) {
    for (const tab of this.elements.tabs) {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const panel of this.elements.panels) {
      panel.classList.toggle('is-active', panel.dataset.panel === name);
    }
    if (name === 'analysis') this.runAnalysis();
  }

  showDialog(dialog) {
    this.handleDialogOpen();
    if (!dialog.open) dialog.showModal();
  }

  handleDialogOpen() {
    this.dialogOpen = true;
    this.clock.pause();
    if (this.aiThinking) {
      this.aiGeneration++;
      this.aiThinking = false;
      this.updateEnginePill('ready');
      this.renderBoard({ animate: false });
    }
  }

  handleDialogClose() {
    this.dialogOpen = Boolean(document.querySelector('dialog[open]'));
    if (this.dialogOpen) return;
    this.renderBoard({ animate: false });
    if (this.viewPly === null && this.game.result === RESULTS.ONGOING) this.clock.resume();
    this.maybeTriggerAI();
  }

  openSettings() {
    this.syncSettingsControls();
    this.showDialog(this.elements.settingsDialog);
  }

  openImport() {
    this.elements.importText.value = '';
    this.elements.importHint.textContent = 'FEN and PGN are detected automatically.';
    this.showDialog(this.elements.importDialog);
  }

  async handleImport() {
    const text = this.elements.importText.value.trim();
    if (!text) {
      toast('Paste a FEN or PGN to import.', { type: 'error' });
      return;
    }
    try {
      const isPgn = text.includes('[') || /\d+\.\s/.test(text);
      let game;
      if (isPgn) {
        const parsed = parsePgn(text);
        game = new Game(parsed.startFen);
        for (let index = 0; index < parsed.moves.length; index++) {
          try {
            game.makeSan(parsed.moves[index]);
          } catch {
            throw new Error(`Illegal move "${parsed.moves[index]}" at ply ${index + 1}`);
          }
        }
        if (parsed.result && parsed.result !== '*') game.finish(parsed.result, 'imported');
      } else {
        const position = new Position(text);
        game = new Game(position.fen);
      }
      this.aiGeneration++;
      this.analysisGeneration++;
      this.aiThinking = false;
      this.game = game;
      this.config = { ...this.config, mode: 'local', timeControl: 'none' };
      this.viewPly = null;
      this.selectedSq = -1;
      this.legalForSelected = [];
      this.hintMove = null;
      this.analysis = null;
      this.flipped = false;
      this.cursorSq = 60;
      this.gameStartedAt = Date.now();
      this.boardView.setFlipped(false);
      this.clock.configure(0, 0);
      this.updatePlayerMeta();
      this.updateAnalysisToggle();
      this.resetAnalysisUi();
      this.elements.importDialog.close();
      this.renderAll({ animate: false });
      this.sound.play('notify');
      toast('Position loaded', { type: 'success' });
      this.announce('Position loaded.');
      if (this.settings.autoAnalyze) this.scheduleAnalysis(300);
    } catch (error) {
      toast(error.message || 'Unable to import that game.', { type: 'error', duration: 4200 });
    }
  }

  exportPgn() {
    if (!this.game.history.length) {
      toast('Play a few moves before exporting.', { type: 'error' });
      return;
    }
    const pgn = buildPgn(this.game, {
      White: this.elements.whiteName.textContent,
      Black: this.elements.blackName.textContent,
      Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    });
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `gambit-${new Date().toISOString().slice(0, 10)}.pgn`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast('PGN downloaded', { type: 'success' });
  }

  async copyFen() {
    const fen = this.getViewPosition().fen;
    try {
      await navigator.clipboard.writeText(fen);
      toast('FEN copied to clipboard', { type: 'success' });
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = fen;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      toast('FEN copied to clipboard', { type: 'success' });
    }
  }

  handleBoardKey(event) {
    if (document.querySelector('dialog[open]')) return;
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      event.stopPropagation();
      this.moveCursor(event.key);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.activateCursor();
    }
  }

  handleWindowKey(event) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = document.activeElement?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (document.querySelector('dialog[open]')) return;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        this.handleNav('prev');
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.handleNav('next');
        break;
      case 'Home':
        event.preventDefault();
        this.handleNav('first');
        break;
      case 'End':
        event.preventDefault();
        this.handleNav('last');
        break;
      case 'f':
      case 'F':
        this.handleFlip();
        break;
      case 'u':
      case 'U':
        this.handleUndo();
        break;
      case 'h':
      case 'H':
        this.handleHint();
        break;
      case 'n':
      case 'N':
        this.openNewGameDialog();
        break;
      case 'a':
      case 'A':
        this.toggleAnalysis();
        break;
      default:
        break;
    }
  }

  moveCursor(key) {
    let row = this.cursorSq >> 3;
    let col = this.cursorSq & 7;
    if (key === 'ArrowUp') row = clamp(row + (this.flipped ? 1 : -1), 0, 7);
    if (key === 'ArrowDown') row = clamp(row + (this.flipped ? -1 : 1), 0, 7);
    if (key === 'ArrowLeft') col = clamp(col + (this.flipped ? 1 : -1), 0, 7);
    if (key === 'ArrowRight') col = clamp(col + (this.flipped ? -1 : 1), 0, 7);
    this.cursorSq = row * 8 + col;
    this.renderBoard({ animate: false });
    this.announceSquare(this.cursorSq);
  }

  activateCursor() {
    if (!this.isInteractive()) return;
    const sq = this.cursorSq;
    const piece = this.game.position.board[sq];
    if (this.selectedSq >= 0) {
      const target = this.legalForSelected.find((move) => moveTo(move) === sq);
      if (target) {
        this.tryMove(this.selectedSq, sq);
        return;
      }
    }
    if (piece && (piece > 0 ? WHITE : BLACK) === this.game.turn) this.selectSquare(sq);
    else this.clearSelection();
  }

  handleAction(action, event) {
    switch (action) {
      case 'home':
        event.preventDefault();
        this.openNewGameDialog();
        break;
      case 'new-game':
        this.openNewGameDialog();
        break;
      case 'settings':
        this.openSettings();
        break;
      case 'toggle-theme': {
        const current = document.documentElement.dataset.theme;
        this.settings.theme = current === 'dark' ? 'light' : 'dark';
        saveSettings(this.settings);
        this.applyTheme();
        break;
      }
      case 'flip':
        this.handleFlip();
        break;
      case 'undo':
        this.handleUndo();
        break;
      case 'hint':
        this.handleHint();
        break;
      case 'analyze':
        this.toggleAnalysis();
        break;
      case 'analyze-now':
        this.switchTab('analysis');
        this.runAnalysis();
        break;
      case 'resign':
        this.handleResign();
        break;
      case 'copy-fen':
        this.copyFen();
        break;
      case 'export-pgn':
        this.exportPgn();
        break;
      case 'import':
        this.openImport();
        break;
      case 'review':
        this.elements.gameOverDialog.close();
        this.switchTab('moves');
        this.goToPly(0);
        break;
      case 'rematch':
        this.elements.gameOverDialog.close();
        this.startNewGame(this.config);
        break;
      default:
        break;
    }
  }
}

export function createApp() {
  return new GambitApp();
}
