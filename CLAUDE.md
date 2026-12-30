# CLAUDE.md

A static page that shows several Twitch streams in a layout the user builds. `docs/DESIGN.md` is the full design. Read it before starting work. If something in it is wrong, tell the owner and change it in the same commit.

## Commands

```bash
npm run dev         # dev server
npm run check       # type check, lint, unit tests, build, then Playwright; the same as CI
npm test            # unit tests; one file: npm test -- src/layout/solve.test.ts
npm run build       # static site in dist/
npm run preview     # serve dist/
npm run test:e2e    # Playwright against dist/, so run the build first
```

Use Node 24. Playwright needs `npx playwright install chromium` once.

Keep TypeScript at `~6.0`, because `typescript-eslint` does not support newer versions yet. A new runtime dependency needs a reason in its commit message.

## Hard rules

1. The canvas holds players and nothing else: no headers, frames, badges, loading text, error text or buttons.
2. Nothing on the page ever covers a player. That rules out modals, toasts and tooltips over the canvas.
3. Players cannot be dragged or resized on the canvas. Their position comes only from the layout.
4. A layout never overlaps, and no slot is smaller than 400×300.
5. Changing the layout, reordering or focusing streams, or hiding the sidebar never reloads a player or chat that stays on the page.
6. Nobody pushes to `main`. Every change arrives by pull request, and only the repository owner merges.

## Code

- Code is grouped by feature in `src/`. Files in `layout/`, `state/` and `twitch/` contain no React, apart from the one hook.
- Unit tests sit beside the file they test. Playwright tests are in `e2e/`.
- Styles are plain CSS modules with native nesting.
- The React Compiler is not used.

## How the real Twitch player behaves

v1 learned these from live Twitch. Do not remove a workaround because it looks unnecessary, and do not change timeouts without testing on live streams.

- Moving an iframe in the page reloads it. Render players and chats sorted by channel name, and apply order through position only.
- Anything covering a player while it starts blocks autoplay, even a 1 px transparent border. Twitch sends no event for it. Where a player is cut off by scrolling, anything drawn above the hidden part counts too, so the canvas is drawn above the sidebar. Background tabs block autoplay too.
- After a fresh load with sound on, Twitch may mute itself and then ignore `setMuted(false)`. The session rebuilds the player once after the first click.
- `isPaused()` is true for an offline channel. Wait for the `playing` event to know that playback began.
- Changing quality mid-stream can buffer forever. The session rebuilds the player if that happens.
- Twitch starts a player only once about half of it is visible. One that starts out of view waits, and starts by itself when it is scrolled into view.
- Twitch pauses a player that is scrolled out of view or in a background tab, sound on or off, and does not resume it. In a background tab, it leaves a player running if the user pressed play inside that player since it loaded. It can ignore `play()` for the first quarter of a second after the player is back.
- `online` also fires on every normal start of a live channel.
- Getters return old values for about a second after a command.
- Some players become ready and never start. The session retries, rebuilds once, then reports `stalled`.

## Commit messages and pull request titles

Every commit message and pull request title follows [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): description`.

- **Types:** `feat`, `fix`, `perf`, `refactor`, `style`, `test`, `docs`, `build`, `ci`, `chore` and `revert`.
- **Scopes** are optional and match the source folders: `layout`, `state`, `twitch`, `canvas` and `sidebar`.
- **Description:** lower case, no full stop, written as an instruction, such as “add” rather than “added”.
- **Breaking changes** take a `!` before the colon. Here that means a change that loses or cannot read someone’s saved streams or layouts.
- **During the rebuild,** end each commit with a `Step: <number>` footer, so the history still shows which step it belongs to.

| Work | Message |
| --- | --- |
| Step 1 | `build: set up Vite, checks and workflows` |
| Step 2 | `feat(layout): add the layout engine` |
| Step 4, a fault | `fix(twitch): reset the retry count once a stream plays` |
| Step 4, an improvement | `perf(twitch): stop polling for the quality list` |
| Step 9, the pull request | `feat!: rebuild the viewer as v2` |

The pull request title matters most, because squash merging makes it the commit message on `main`. The `check` job fails if the title does not match `^(feat|fix|perf|refactor|style|test|docs|build|ci|chore|revert)(\([a-z-]+\))?!?: .+`. It also runs when a title is edited, and it reads the title from an environment variable rather than putting it straight into a shell command.

GitHub’s own **Revert** button writes a title that fails this check. Change it to `revert: <original title>`.
