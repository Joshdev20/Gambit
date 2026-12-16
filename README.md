# Gambit

**Chess, refined.** A premium, offline-first chess app with a built-in engine, tournament clocks, live analysis, full PGN support, and a guided practice mode that teaches the game move by move. No accounts, no backend, no network calls.

![Version](https://img.shields.io/badge/version-2.3.4-c8a15a)
![Offline](https://img.shields.io/badge/offline-first-2f7d5b)
![Tests](https://img.shields.io/badge/tests-26%20passing-2f7d5b)

## Highlights

- **Welcome first** — a designed landing screen introduces the three ways to play, surfaces a saved game, and keeps the board one click away. Practice is the primary first step. No clock, a gentle opponent, a move-by-move coach in plain English, and a compact guide to how each piece moves.
- **Built-in engine** — negamax with alpha-beta pruning, iterative deepening, quiescence search, transposition tables, killer/history move ordering, and a tapered evaluation (material, pawn structure, king safety, mobility).
- **Five strength levels** — Beginner (600) through Master (2250), each with its own depth, time budget, randomness, and blunder profile. An opening book keeps the first moves human. Practice adds a sixth, deliberately gentle coach that only plays quiet moves and never attacks first, so beginners can learn without being punished.
- **Tournament clocks** — bullet, blitz, rapid, and classical presets with increment, low-time warnings, timeout detection, and pause/resume across dialogs, reviews, and tab switches.
- **Live analysis** — evaluation bar, score, depth, nodes, speed, and principal variation, streamed from a Web Worker so the interface never blocks.
- **PGN and FEN** — paste a game or position, load a `.pgn` file, copy the current FEN, and export a standards-compliant PGN with headers.
- **Game review** — step through the move list with buttons or keyboard, jump to any ply, and return to the live position.
- **Autosave and resume** — the current game, clocks, move history, settings, and practice progress are saved locally, so a refresh or accidental close does not lose the game.
- **Polished interaction** — a full-viewport game shell with the board as the dominant surface, drag or tap to move, legal-move hints, last-move and check highlights, captured-material trays, promotion picker, sounds, and smooth piece animation. Practice goes further: the board fills the screen and the lesson card sits beside it on wide screens or directly below it on phones, with no scrolling to reach **Show me**.
- **Four board finishes, light/dark/system themes, responsive layouts** from 320 px phones to wide desktops.
- **Accessible by default** — ARIA chess grid, screen-reader announcements, full keyboard play, visible focus states, reduced-motion support, and AA-conscious contrast.
- **Installable PWA** — service worker precaches the shell, JavaScript, CSS, and fonts. A dismissible install notice offers the browser install prompt, with Add to Home Screen guidance on iOS. After installation, Gambit launches and plays with no connection, and it respects the phone's status-bar and home-indicator safe areas.

## Quick start

Requires Node.js 20 or newer.

```bash
npm install
npm run dev       # http://localhost:12000
```

Production build and local preview:

```bash
npm run build
npm run preview
```

Run the test suite:

```bash
npm test
```

## How to play

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Select or move | Click a piece, then a destination; or drag | Arrow keys move the board cursor, `Enter` / `Space` selects and moves |
| New game | **New game** | `N` |
| Learn the game | Choose **Practice** in the new-game dialog | — |
| Flip board | **Flip** | `F` |
| Undo | **Undo** | `U` |
| Hint | **Hint** | `H` |
| Toggle analysis | **Analyze** | `A` |
| Browse history | Move-list buttons or arrows | `←` / `→`, `Home` / `End` |

Practice starts with no clock and gives the board the whole screen. The lesson card is beside the board on desktop and directly below it on phones, always in the first viewport. It names one goal at a time — centre, knight, castle — and explains the next move in plain English. After every coach move it explains what changed, what the coach is threatening, and compares that with a suggested reply: **Coach** shows the idea behind the move, and **You next** shows a response and whether it defends the attacked piece. **Show me the move** highlights the exact piece and target, **Why?** swaps the card copy for the full explanation without covering the board, **Take back** undoes your last turn, and **Pieces** opens a one-minute guide to how every piece moves. The practice coach only plays quiet moves, so it never attacks first. Suggestions skip any move that would repeat a previous position, trigger the fifty-move rule, or leave only insufficient material, and the coach prefers fresh, non-repeating replies. Open **Settings** to switch theme, board finish, coordinates, legal-move hints, sound, auto-analysis, and animations. Preferences persist in `localStorage`.

## Architecture

```text
src/
├── engine/            Rules and position model, independent of the UI
│   ├── position.js    Board state, make/unmake, Zobrist hashing
│   ├── movegen.js     Legal move generation
│   ├── attacks.js     Attack and check detection
│   ├── san.js         SAN parsing and formatting
│   ├── pgn.js         PGN import/export
│   └── game.js        Game history, results, repetition and fifty-move rules
├── ai/
│   ├── search.js      Iterative deepening, alpha-beta, quiescence, TT
│   ├── evaluate.js    Tapered evaluation
│   ├── book.js        Opening book
│   ├── levels.js      Strength presets, including the gentle practice coach
│   └── worker.js      Engine Web Worker entry point
├── ui/
│   ├── app.js         Application controller and game flow
│   ├── board-view.js  Board rendering, drag/drop, arrows, animation
│   ├── clock.js       Clock state machine
│   ├── engine-client.js  Worker RPC with request generations
│   ├── coach.js       Beginner-friendly move explanations and move notes
│   ├── install.js     PWA install prompt and dismissible notice
│   ├── overlays.js    Toasts, dialogs, promotion, material balance
│   ├── pieces.js      SVG sprite loader
│   ├── sound.js       Web Audio cues
│   └── storage.js     Versioned settings and saved-game persistence
├── styles/            Tokens, layout, welcome, board, sidebar, practice, dialogs, responsive
└── main.js            Boot, fonts, service worker registration
```

The rules engine is UI-agnostic and covered by perft and rules tests. The AI runs in a dedicated worker, so searching never blocks input or animation. The UI keeps a generation counter for engine requests, which prevents stale analysis or AI moves from landing after undo, import, or a new game.

## Testing

`npm test` runs Vitest:

- Perft reference counts from the starting position (depth 1–4) and tactical positions.
- Castling, en passant, promotion, check, checkmate, stalemate, repetition, and fifty-move rules.
- SAN generation and parsing, including disambiguation, captures, checks, and mate suffixes.

Browser smoke checks cover the welcome-to-game flow, saved-game resume, the full-screen practice shell at 320–1440 px and landscape, **Show me**, the inline **Why?** explanation, the coach/you comparison, **Take back**, the piece guide, AI and two-player modes, and offline reload. The service worker precaches the app shell, piece artwork, hashed bundles, and font files, so both the welcome screen and the board render with the network disabled.

## Deployment

Gambit is a static Vite application. Run `npm run build` and publish the generated `dist/` directory. Configure the host to serve `index.html` for unknown paths, and keep HTTPS enabled so the service worker and install prompt can register.

The GitHub Actions workflow in `.github/workflows/ci.yml` runs the unit suite and production build on every push to `main` and every pull request.

## Browser support

Current Chrome, Edge, Firefox, and Safari. Gambit uses ES modules, Web Workers, native `<dialog>`, `color-mix()`, and `backdrop-filter`. The PWA install and offline cache require HTTPS (or `localhost`).

## Attribution

- Chess piece artwork: [Cburnett](https://en.wikipedia.org/wiki/User:Cburnett) and [Rfc1394](https://en.wikipedia.org/wiki/User:Rfc1394), via Wikimedia Commons, adapted by [shaack](https://github.com/shaack/cm-chessboard). Licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The full notice is retained in `public/assets/pieces.svg`.
- Inter and Instrument Serif are distributed under the SIL Open Font License 1.1 via Fontsource.

## License

Original source code is released under the MIT License. The piece artwork remains CC BY-SA 3.0 as described above.
