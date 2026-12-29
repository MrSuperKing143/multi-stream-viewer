# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev         # dev server on http://localhost:3000
npm run check       # typecheck, lint and unit tests, the same as CI
npm test            # unit tests; one file: npm test -- tests/layout.test.ts
npm run build       # static export to out/
npm run preview     # serve the built out/ directory
```

Tests cover `lib/` (layout, state, storage, the Twitch session). Components have no tests, so check UI changes in a browser.

Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`), after `npm run check` passes.

## Constraints

- **Static export only** (`output: "export"`): no API routes, server actions or other server runtime.
- **The app is client-only.** `app/page.tsx` loads `MultiStreamViewer` with `ssr: false`, which is what lets state initialise from `localStorage` without a hydration mismatch.
- **React Compiler is on.** Don't add `useMemo`/`useCallback`/`memo`. Use `useEffectEvent` for effect callbacks that need the latest props or state.
- **Keep `next.config.ts` the only Next config.** A `next.config.js` silently takes precedence. For that reason the deploy workflow must not set `static_site_generator` on `configure-pages`, which would create one.

## Architecture

`components/multi-stream-viewer.tsx` wires everything together. It holds the persisted state (`hooks/use-viewer-state.ts`), what each embed reports (`runtimeById`) and reload tokens, and passes data and callbacks down.

### Preferences and runtime

- **Preferences** (`player.preferences`) are what the viewer asked for. They are persisted and change only through `viewerReducer`. Buttons and sliders show preferences.
- **Runtime** (`PlayerRuntime`) is what the embed is doing: playing, offline, blocked, stalled. It is never persisted and is shown as status text.

To change playback, dispatch a preference change and nothing else. `useTwitchPlayer` passes preferences to a `TwitchSession` (`lib/twitch-session.ts`), which sends the embed whatever differs.

Embed state is copied back into preferences only when the viewer must have caused it, such as pausing in Twitch's own controls. Offline streams, blocked autoplay and Twitch's own fallbacks must never be saved as if the viewer chose them.

### How the real embed behaves

Observed against live Twitch, and mostly undocumented:

- `isPaused()` is true for an offline channel, and false for one stuck before playback starts. Use the `playing` event to know that playback began.
- **Anything covering the video while it starts blocks autoplay**, even a 1px border with `pointer-events: none`. The console says "requirements for autoplay were not met: style visibility". No event fires, `play()` does nothing, and `isPaused()` is still false. The video starts by itself once uncovered. So the coloured frame is padding around the embed, the loading text sits behind it, and the header stays hidden until the stream has started. Overlapping windows in the Free layout hit this too, and the sidebar says so. So did Next's floating dev button, which is why `devIndicators` is off. Background tabs are affected as well, and a tab driven by the Claude in Chrome extension reported everything as covered, so test in a clean, visible window. To see what the browser thinks, use an `IntersectionObserver` with `trackVisibility` and read `isVisible`.
- **On a fresh load with sound on, Chrome doesn't block the stream: Twitch mutes itself and plays.** `playbackBlocked` never fires. From then on the embed ignores `setMuted(false)`, even after a click, so the session rebuilds it once after the first interaction. `playbackBlocked` does fire if the browser refuses muted playback too, which has only been checked by simulating it.
- Now and then an embed becomes ready and never plays. The session calls `play()` again, then rebuilds the embed once, then reports `stalled`.
- Changing quality mid-stream can buffer forever, and also fires `pause`. Setting quality at `ready` works, so the session rebuilds the embed if a change hangs.
- Getters return old values for a moment after a command.

### Embed lifecycle

An embed is recreated when `channel` or its reload token changes. Hiding a player destroys its embed. **Moving an iframe in the DOM reloads it**, so windows and chats render sorted by id, and list order is applied through position and `z-index` only.

### Layout

`arrange()` in `lib/layout.ts` is a pure function from state and canvas size to window positions, and nothing is dispatched when the canvas resizes. The canvas is measured with its scrollbars and only scrolls when `overflows` is set; otherwise the scrollbars and the layout keep triggering each other. Free positions are stored with the `canvas` size they were saved against and mapped to the current size on render. Anything that writes `player.rect` must rebase all of them to the same canvas, as `place-player` and `tidy-layout` do.

Twitch requires the video to be at least 400x300, so windows are at least that plus the frame. If a layout can't fit, the canvas scrolls.

### Persistence

State is saved under `multi-stream-viewer:v2`. `sanitizeState` rebuilds it field by field, so a new persisted field is dropped on reload unless it is added there as well as to `types/viewer.ts` and the defaults. v1 data is migrated on first load and never overwritten.

## Styling

Each component has a SCSS module in `styles/`, with shared mixins in `styles/_shared.scss` and colours in `styles/globals.scss`. Amber (`--sound`) means audible and violet (`--selected`) means selected; don't use either for anything else.
