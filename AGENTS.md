# Gambit repository notes

## Commands

- `npm run dev` — Vite dev server on port 12000.
- `npm test` — Vitest unit, rules, SAN, and perft suites.
- `npm run build` — production build in `dist/`.
- `npm run preview` — serve the production build on port 12000.

## Structure

- `src/engine/` is UI-agnostic: position model, legal move generation, SAN, PGN, and game history. Keep it free of DOM imports.
- `src/ai/` runs in a Web Worker. Search is iterative-deepening negamax with alpha-beta, quiescence, a transposition table, and a tapered evaluation. Level personality lives in `levels.js`.
- `src/ui/app.js` owns game flow, clocks, dialogs, analysis, import/export, and keyboard handling. `screen` is `welcome` or `game`; `showWelcome()`/`showGame()` switch views, scroll to top, pause/resume the clock, and gate AI. Practice mode is a first-class mode alongside `ai` and `local`.
- `src/ui/install.js` owns the PWA install notice. It listens for `beforeinstallprompt`, falls back to browser/iOS instructions, hides in standalone mode, and remembers dismissal under `gambit.install.dismissed.v1`.
- `src/ui/coach.js` turns move metadata into plain-English explanations. Keep it UI-free: it reads `fenBefore`, move flags, and undo data, and returns copy for the coach panel.
- `src/ui/board-view.js` owns square/piece DOM, drag-and-drop, arrows, and animation.
- `src/styles/` uses design tokens in `tokens.css`; `welcome.css` owns the landing page and full-viewport game shell; `practice.css` owns the guided lesson dock; responsive overrides live in `responsive.css`.

## Conventions

- Keep engine results deterministic and testable; add perft or rules tests for move-generation changes.
- Guard async engine responses with the app's generation counters so stale AI or analysis results cannot land after undo, import, or a new game.
- Any dialog that pauses interaction must restore the board's interactive state when it closes (`handleDialogClose` re-renders the board).
- Clock resume is only valid for an ongoing game at the live position; reviews and finished games must stay paused.
- Practice mode forces the beginner engine and no clock. A persistent lesson dock sits beside the board with one goal at a time (centre, knight, castle), a plain-English next step, and a **Show me** suggestion. The move list is the default tab; **Full notes** opens the detailed coach panel. Keep the dock visible without scrolling on stacked layouts, and keep the board and dock in the first viewport on phones.
- Saved games live under `gambit.game.v1` in `storage.js`. Call `persistGame()` after anything that changes history, clocks, or mode state, and keep the version gate so old saves are discarded safely. A fresh load must not create a save until the player starts a game; `persistGame()` is gated by `hasSavedGame`.
- The welcome view is the default. The game view is a fixed 100dvh shell on desktop; keep the board sized from viewport height and the sidebar at full height. On mobile the board stacks above the sidebar, with controls ordered directly under the board.
- Preserve the CC BY-SA 3.0 notice in `public/assets/pieces.svg` and the attribution in `README.md`.

## Verification

- `npm test` must pass.
- Production build: `npm run build`.
- Offline check: load the preview, wait for the service worker to activate, then reload with the network disabled. The welcome screen and hero board must render; starting practice must render all 32 pieces.
- Practice smoke check: fresh storage opens the welcome screen with no saved-game card; the primary CTA starts practice with the lesson dock visible, the move list active, and `∞` clocks; **Show me** highlights a suggested move; play it and confirm the dock advances to the next goal; **Full notes** opens the coach; return to the welcome screen, confirm the continue card, reload, and confirm the game resumes.
