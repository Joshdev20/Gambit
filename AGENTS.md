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
- `src/ui/board-view.js` owns square/piece DOM, drag-and-drop, arrows, and animation. Move entry/exit uses opacity only; do not add scale keyframes. `commitMove` plays a sound for every move before any game-end sound. Hint arrows use `vector-effect: non-scaling-stroke`, so their CSS width is in pixels; keep the hint line at 5px so it stays visible.
- `src/styles/` uses design tokens in `tokens.css`; `welcome.css` owns the landing page and full-viewport game shell; `practice.css` owns the full-screen practice layout, lesson dock, and piece guide; responsive overrides live in `responsive.css`. Installed PWAs use `viewport-fit=cover` with an opaque `black` iOS status bar; every top-level shell padding must include `--safe-top`/`--safe-bottom` (and left/right in landscape), and board sizes must subtract those insets. `--safe-top` adds 12px of mobile/standalone breathing room; keep it so header controls stay tappable below the iPhone clock and battery.

## Conventions

- Keep engine results deterministic and testable; add perft or rules tests for move-generation changes.
- Guard async engine responses with the app's generation counters so stale AI or analysis results cannot land after undo, import, or a new game. AI and practice-coach moves must keep the top thinking banner visible for at least `MIN_AI_THINK_MS` (2000ms) before committing.
- Any dialog that pauses interaction must restore the board's interactive state when it closes (`handleDialogClose` re-renders the board).
- Clock resume is only valid for an ongoing game at the live position; reviews and finished games must stay paused.
- Practice mode uses the `practice` level in `levels.js` (`gentle: true`), no clock, and no opening book. The worker returns a random quiet move that does not capture or give check, so the practice coach cannot win by attacking. The board fills the viewport and the sidebar is hidden; the lesson card sits beside the board on wide screens and directly below it on stacked layouts. **Show me the move** selects the piece and target, **Why?** swaps the card body to the full explanation (never an absolute overlay), **Take back** undoes the last turn, and **Pieces** opens the piece guide. After a coach move the card explains the move and any new attack, then shows a **Coach** / **You next** comparison; keep the body short and put full detail in the **Why?** copy. Keep the dock inside the first viewport at every supported size; no scrolling should be needed to reach the hint controls.
- Saved games live under `gambit.game.v1` in `storage.js`. Call `persistGame()` after anything that changes history, clocks, or mode state, and keep the version gate so old saves are discarded safely. A fresh load must not create a save until the player starts a game; `persistGame()` is gated by `hasSavedGame`.
- Welcome design is intentionally tactile, not gradient-led: primary CTAs use `--cta-bg`/`--cta-text` solid fills, mode cards use solid surfaces, and the hero board uses a solid wood frame with gold corner brackets. Keep homepage buttons and the AI thinking banner free of `linear-gradient` fills.
- The welcome headline types the final `noise.` word through `data-typewriter`; keep the `<br>` before it so the headline stays three lines and never shifts. Respect `prefers-reduced-motion` by showing the full word and hiding the caret. Scroll reveals start at opacity `0.9` so content remains readable even if the observer has not fired.
- The welcome view is the default. The game view is a fixed 100dvh shell on desktop. Practice uses `app[data-mode='practice']` to hide the sidebar and size the board from viewport height (wide screens) or width (stacked screens); the lesson dock follows the board and must stay above the fold. AI and local games keep the original board + sidebar shell.
- Preserve the CC BY-SA 3.0 notice in `public/assets/pieces.svg` and the attribution in `README.md`.

## Verification

- `npm test` must pass.
- Production build: `npm run build`.
- Offline check: load the preview, wait for the service worker to activate, then reload with the network disabled. The welcome screen and hero board must render; starting practice must render all 32 pieces.
- Practice smoke check: fresh storage opens the welcome screen with no saved-game card; the primary CTA starts practice with the full-screen board and lesson dock in the first viewport; **Show me the move** highlights the exact piece and target without scrolling; play it and confirm the gentle coach replies with a quiet move and the dock advances; the card names the coach move, explains it, and shows **Coach** / **You next**; **Why?** swaps the body copy without covering the board; **Take back** removes both plies; **Pieces** opens the guide; return to the welcome screen, confirm the continue card, reload, and confirm the game resumes.
