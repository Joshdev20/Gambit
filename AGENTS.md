# Gambit repository notes

## Commands

- `npm run dev` — Vite dev server on port 12000.
- `npm test` — Vitest unit, rules, SAN, and perft suites.
- `npm run build` — production build in `dist/`.
- `npm run preview` — serve the production build on port 12000.

## Structure

- `src/engine/` is UI-agnostic: position model, legal move generation, SAN, PGN, and game history. Keep it free of DOM imports.
- `src/ai/` runs in a Web Worker. Search is iterative-deepening negamax with alpha-beta, quiescence, a transposition table, and a tapered evaluation. Level personality lives in `levels.js`.
- `src/ui/app.js` owns game flow, clocks, dialogs, analysis, import/export, and keyboard handling.
- `src/ui/board-view.js` owns square/piece DOM, drag-and-drop, arrows, and animation.
- `src/styles/` uses design tokens in `tokens.css`; responsive overrides live in `responsive.css`.

## Conventions

- Keep engine results deterministic and testable; add perft or rules tests for move-generation changes.
- Guard async engine responses with the app's generation counters so stale AI or analysis results cannot land after undo, import, or a new game.
- Any dialog that pauses interaction must restore the board's interactive state when it closes (`handleDialogClose` re-renders the board).
- Clock resume is only valid for an ongoing game at the live position; reviews and finished games must stay paused.
- Preserve the CC BY-SA 3.0 notice in `public/assets/pieces.svg` and the attribution in `README.md`.

## Verification

- `npm test` must pass.
- Production build: `npm run build`.
- Offline check: load the preview, wait for the service worker to activate, then reload with the network disabled. The board must render.
