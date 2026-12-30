# Multi-stream viewer v2 design

Dec 30, 2026

## Scope

v2 is a static web page that shows several Twitch streams in a layout the user builds, with controls and chat in a sidebar. It has no backend and no accounts, and it is hosted on GitHub Pages.

### Hard rules

These hold in every step and every later change. Copy them into `CLAUDE.md`.

1. The canvas holds players and nothing else: no headers, frames, badges, loading text, error text or buttons.
2. Nothing on the page ever covers a player. That rules out modals, toasts and tooltips over the canvas.
3. Players cannot be dragged or resized on the canvas. Their position comes only from the layout.
4. A layout never overlaps, and no slot is smaller than 400×300.
5. Changing the layout, reordering or focusing streams, or hiding the sidebar never reloads a player or chat that stays on the page.
6. Nobody pushes to `main`. Every change arrives by pull request, and only the repository owner merges.

Rules 2 and 4 are also [Twitch’s own embed requirements](https://dev.twitch.tv/docs/embed/). A covered or undersized player also fails to autoplay.

### Left out on purpose

- The Free, Grid and Focus layout modes (the focus button covers the last one), along with snapping, grid lines and stacking order
- The coloured frame and the header on each player; the sidebar shows that information
- The settings window, including the “open on load” chat choice; the last chat used reopens instead
- YouTube, Kick, VODs, clips and Twitch login

## Stack

Use Vite, React and TypeScript, with plain CSS modules. Next.js goes: this is one client-only page, so its server features only added workarounds.

| Part | Choice | Why |
| --- | --- | --- |
| Build | Vite 8 | Outputs static files; `base: "./"` makes them work under any GitHub Pages path |
| UI | React 19, no React Compiler | The sidebar and layout editor are stateful, and v1’s working control code can be reused |
| Language | TypeScript 6.0, strict | Type checks catch mistakes in Claude Code’s changes before the owner tests them |
| Styles | CSS modules with native nesting | Sass is no longer needed |
| State | One reducer, saved to `localStorage` | No state library for an app this size |
| Unit tests | Vitest 5 | Layout maths, state and the Twitch session |
| Browser tests | Playwright | Proves nothing covers or reloads a player |
| Lint | ESLint 10 with `typescript-eslint` | Same check locally and in CI |

Pin TypeScript to `~6.0`. Version 7 is out, but `typescript-eslint` 8.79 only supports versions below 6.1.

The only runtime dependencies are `react`, `react-dom` and the Geist font. `react-rnd` goes, because nothing is dragged on the canvas. A new runtime dependency needs a reason in its commit message.

Use Node 24 locally and in CI, as v1’s workflow does. The font package is `@fontsource-variable/geist`, which is bundled with the site, so nothing loads from Google.

## Page layout

The page keeps v1’s shape: a canvas on the left and a 350 px sidebar on the right that can be hidden. The button for that is a 16 px strip between the two, which stays when the sidebar is hidden.

Page layout, showing the Watch view with the 1 + 2 layout:

```text
+-----------------------------+--------------+------------------------+
|                             |              | Layout: 1 + 2   [Edit] |
|                             |    Slot 2    | Add a channel          |
|                             |              +------------------------+
|                             |              | stream_a        Slot 1 |
|           Slot 1            +--------------+ stream_b        Slot 2 |
|                             |              | stream_c        Slot 3 |
|                             |              | stream_d        Parked |
|                             |    Slot 3    +------------------------+
|                             |              | stream_a chat          |
|                             |              |                        |
+-----------------------------+--------------+------------------------+
              canvas: players only                 sidebar: 350 px
```

The sidebar has two views. **Watch** holds the layout picker, the add form, the stream controls and chat. **Edit layout** replaces those while the user builds a layout, and the streams keep playing beside it.

From top to bottom, **Watch** shows the layout picker with an **Edit** button, the add form, the stream rows, then the open chat, which takes the remaining height.

- **Canvas:** plain black background, so the black bars Twitch adds around a video blend in, with 4 px gaps between slots. An empty slot is blank, and an empty page is a blank canvas with the add form focused in the sidebar.
- **Stream controls:** play, mute, volume, quality, solo, focus, reload, take off canvas, remove and a drag handle, plus mute all and pause all. Solo unmutes that stream and mutes every other one. Moving a muted stream’s volume slider unmutes it. The list shows up to four streams at once, or as few as two in a short window; with more, it scrolls on its own, so chat keeps its space. It also scrolls when a row is dragged near its edge.
- **Status:** loading, offline, blocked, stalled and error messages appear in that stream’s row, next to its slot number. Amber marks a stream you can hear, on its speaker icon and volume slider, and violet marks the focused one. Do not use either colour for anything else, apart from violet for the keyboard focus outline.
- **Chat:** always at least 440 px high with its heading, because Twitch’s own header and message box use up to 270 px and leave no room for messages below that. In a short window, the sidebar scrolls. Clicking a stream’s name opens its chat, and the open one has a chat icon beside its name. The sidebar uses the background colour of Twitch’s dark chat, so that the two look like one panel. Previous and next buttons cycle through the rest in list order. The first stream added opens its chat. Removing the stream whose chat is open switches to the next one, or to the one before it at the end of the list.
- **Windows under 900 px wide:** the sidebar moves below the canvas and takes up to 45% of the height, or 440 px if that is more, while the canvas keeps at least 300 px. From 640 px wide, chat sits beside the controls. Also, the strip that hides it becomes a bar between the two. The page itself never scrolls, only the sidebar and the canvas do, because Twitch pauses players that are scrolled out of view. Phones are not a target, because Twitch’s minimum player is wider than most phone screens.

## Layouts

The user builds a layout by splitting the canvas into slots. Streams then fill the slots in the order of the sidebar list. Splits always fill the canvas exactly, so slots cannot overlap or leave holes.

Building the 1 + 2 layout:

```text
 Start             Split slot 1 right   Split slot 2 down    Drag the divider
+-------------+    +------+------+      +------+------+      +---------+---+
|             |    |      |      |      |      |  2   |      |         | 2 |
|      1      | -> |  1   |  2   |  ->  |  1   +------+  ->  |    1    +---+
|             |    |      |      |      |      |  3   |      |         | 3 |
+-------------+    +------+------+      +------+------+      +---------+---+
```

### The editor

- It is a small live preview inside the sidebar, in the shape of the canvas. Each slot shows its number and its share of the canvas’s width and height, such as 67% × 50%. Dividers are dragged there, never on the canvas.
- Selecting a slot offers **Split right**, **Split down** and **Remove**. Remove is disabled on the only slot. Selecting a split, by clicking one of its dividers, offers **Make equal**.
- Dividers can also be moved with the arrow keys. Escape cancels a drag.
- The canvas changes only on **Save**, so streams do not keep resizing during an edit. Saving a layout also selects it. **Cancel** discards the draft.
- Layouts can be named, duplicated and deleted. Editing a built-in layout makes a copy. A copy is not saved until the user presses **Save**. Delete asks first, inside the sidebar. Deleting the layout in use goes back to choosing one automatically.
- The editor warns when a layout would need scrolling at the current window size, or when the smallest slots will be larger than the preview shows, because of Twitch’s minimum size.

### Built-in layouts

| Name | Slots | Shape |
| --- | --- | --- |
| Single | 1 | One slot |
| Side by side | 2 | Two equal columns |
| 1 + 2 | 3 | One slot on the left, two thirds wide, with two stacked on the right |
| 2 × 2 | 4 | Two columns, two rows |
| 1 + 3 | 4 | One slot on top, two thirds high, with three side by side below |
| 3 × 2 | 6 | Three columns, two rows |
| 3 × 3 | 9 | Three columns, three rows |

Until the user picks a layout, the page uses the first of these with enough slots for the streams on the canvas. Streams taken off the canvas do not count. Past nine streams it stays on 3 × 3 and the rest are parked. The first choice in the layout picker is **Automatic**, which shows the layout in use and goes back to this after the user has picked another one.

### Which stream goes where

The stream list in the sidebar sets the order. The first stream fills slot 1, the next fills slot 2, and so on, with slots numbered in reading order through the splits. Each row shows its slot number.

Streams past the last slot are **parked**. Streams the user takes off the canvas are marked **Off** and skipped. Both stay in the sidebar and keep their settings and chat, but have no player.

Each row has a drag handle to reorder the list. With the handle focused, the up and down arrow keys do the same. Escape cancels a drag.

A dragged row moves up and down only. Ignore sideways pointer movement, and keep the row inside the list, so it can never slide over the canvas.

| Action | Result |
| --- | --- |
| Add a stream | Goes to the end of the list, and gets a slot if one is free |
| Drag a row | The stream moves there and the ones in between shift by one, in the list and on the canvas |
| Take a stream off the canvas | Keeps its place in the list; the streams after it move up a slot |
| Put it back | Returns to the same place; the streams after it move down a slot |
| Switch or edit the layout | The list does not change; slots fill again from the top, and extra streams are parked |
| Remove a stream | The streams after it move up a slot |

The canvas updates when the row is dropped, not during the drag. Capture the pointer while dragging, here and in the layout editor, because the Twitch iframes beside the sidebar otherwise swallow the movement.

### Focus

Each stream row has a **Focus** toggle. Turning it on moves that stream to the largest slot and shifts the streams in between along by one. Turning it off puts every stream back.

For example, focusing stream 3 in a layout where slot 1 is the largest:

| Slot | Normal | Stream 3 focused |
| --- | --- | --- |
| 1 (largest) | Stream 1 | Stream 3 |
| 2 | Stream 2 | Stream 1 |
| 3 | Stream 3 | Stream 2 |

- Focus never changes the list order. A pure function works out the canvas: fill the slots from the list, then take the focused stream out of its slot and insert it at the largest one.
- The sidebar rows do not move when focus is turned on or off, and each row keeps showing its normal slot.
- Only one stream is focused at a time. Focusing another one starts again from the normal order.
- The largest slot is the one with the biggest share of the canvas, worked out from the layout’s ratios so that resizing the window cannot change it. On a tie, the lowest slot number wins.
- If the stream is already in the largest slot, the toggle turns on and nothing moves.
- Switching layout keeps the focus and applies it to the new layout’s largest slot. Parking, removing or taking the focused stream off the canvas ends it.
- Dragging a row while a stream is focused changes the normal order underneath.
- The toggle is disabled for streams without a slot.
- Focus does not change sound or chat, and it reloads nothing. It is saved, so it survives a page reload.

### Fitting slots to the canvas

`solveLayout(root, canvas, gap)` is a pure function that returns a rectangle for every slot.

1. Work out the smallest size each branch needs, from 400×300 slots plus gaps.
2. Use the canvas size, or that minimum where the canvas is smaller. The canvas then scrolls.
3. Share each split by its ratios. Hold any child that falls under its minimum at that minimum, and share the rest again.
4. Round the edges, not the sizes, so slots meet on whole pixels.

Four slots across need a canvas of at least 1612 px. On a 1920 px screen that means hiding the sidebar.

Twitch pads the video with black bars when a slot is not 16:9. That is expected; do not crop it.

Measure the canvas including its scrollbars, and let it scroll only when `solveLayout` says the layout does not fit. When it does scroll, solve again with the scrollbar’s width taken off. Otherwise the scrollbars and the layout keep triggering each other, as they did in v1.

## Twitch players and chat

Use v1’s Twitch code as the base, then review and improve it. `TwitchSession` has no React in it, has its own tests, and handles behaviour that Twitch does not document, so a rewrite would mean finding the same problems again.

### Files to bring over from v1

Copy these with `git checkout v1-final -- <path>`, then move them into the new structure. Do not copy anything outside the two lists below without asking.

- `lib/twitch-session.ts` and `tests/twitch-session.test.ts`
- `lib/twitch-script-loader.ts` and `types/twitch-player.d.ts`
- `lib/channels.ts` and `tests/channels.test.ts`
- `hooks/use-twitch-player.ts`, adapted to the new state
- `components/control-icons.tsx`

Use these v1 files as starting points, and change them freely to fit this design:

- `components/add-stream-form.tsx`, `components/player-controls-panel.tsx` and `components/chat-panel.tsx`, with their styles
- `styles/globals.scss` for the colours and base styles, converted to plain CSS
- `.github/workflows/deploy.yml`, which already has the right Pages permissions; its checks move to `check.yml`

### Reviewing the v1 code

Do this in step 4, in separate commits, so that any new playback problem can be traced to one change:

1. Bring the files over with only the edits needed to fit v2. All existing tests pass and real streams play. Commit.
2. Fix the three faults below, each with a test that fails first. Commit each one.
3. Make the smaller improvements where they keep every test passing. Commit.

| Finding in `TwitchSession` | Type | Change |
| --- | --- | --- |
| The start retry count never resets. A player that recovered once is reported as stalled on its next slow start, with no retry. | Fault | Reset the count on `playing` |
| If a stream goes offline, comes back and does not start by itself, it shows as paused and is never retried | Fault | Treat `online` as a new start, so the normal retries apply |
| Twitch pauses a player that is scrolled out of view or in a background tab, and leaves it paused. The pause was saved as the user’s choice. Found on live Twitch in step 4. | Fault | Never save a pause made while the player is hidden, and play again once it is back |
| Start timers keep running in a background tab or out of view, where Twitch cannot autoplay, so players are rebuilt and reported as stalled for no reason | Improvement | Pause the start timers while the page is hidden or the player is out of view |
| Every session asks Twitch for the quality list once a second | Improvement | Ask when playback starts and when the quality changes, until the whole list has arrived |
| Every session handles every click and key press on the page | Improvement | Stop listening after the first one that the browser counts as interaction, which is all it needs |

- The first two faults were reproduced with the fake player from v1’s tests, not on live Twitch. Check them on a real stream where possible.
- Do not remove a workaround because it looks unnecessary. The list under **How the real player behaves** says why each one exists.
- Do not change timeouts without testing on live streams.

### Keeping players alive

Moving an iframe in the page reloads it, so players must never follow the layout tree.

- Render players as one flat list, keyed and sorted by channel name.
- Position each with `left`, `top`, `width` and `height` from `solveLayout`. A reorder or a focus changes only those values.
- Create a player only when a stream gains a slot, and destroy it only when the stream loses its slot or is removed.
- Only the reload button and `TwitchSession`’s own recovery may rebuild a player.

### How the real player behaves

v1 learned these from live Twitch:

- Anything covering a player while it starts blocks autoplay, even a 1 px transparent border. Twitch sends no event for it. Where a player is cut off by scrolling, anything drawn above the hidden part counts too, so the canvas is drawn above the sidebar.
- After a fresh load with sound on, Twitch may mute itself and then ignore `setMuted(false)`. The session rebuilds the player once after the first click.
- `isPaused()` is true for an offline channel. Wait for the `playing` event to know that playback began.
- Changing quality mid-stream can buffer forever. The session rebuilds the player if that happens.
- Twitch starts a player only once about half of it is visible. One that starts out of view waits, and starts by itself when it is scrolled into view.
- Twitch pauses a player that is scrolled out of view or in a background tab, sound on or off, and does not resume it. In a background tab, it leaves a player running if the user pressed play inside that player since it loaded. It can ignore `play()` for the first quarter of a second after the player is back.
- `online` also fires on every normal start of a live channel.
- Getters return old values for about a second after a command.
- Some players become ready and never start. The session retries, rebuilds once, then reports `stalled`.

### Wanted and actual state

Keep v1’s split. **Preferences** are what the user asked for, and they are saved. **Runtime** is what the player is doing, and it is never saved. An offline stream or blocked autoplay must never be stored as the user’s choice.

### Chat

- Each chat is an iframe of `https://www.twitch.tv/embed/<channel>/chat?parent=<hostname>&darkpopout`.
- Give each chat iframe `allow="clipboard-write"`. Without it, the browser stops browser extensions that run inside the chat, such as FrankerFaceZ, from copying messages.
- When a channel raids another, Twitch’s chat goes to `/<target>/chat`, without `/embed`. That page sends `X-Frame-Options: SAMEORIGIN`, so the browser shows “refused to connect” instead. The page cannot read where a chat went, but it sees the iframe load a second time, and then replaces it with a new one for the same channel.
- Show one chat at a time. Load each when it is first opened, then keep it in the page and hide it with `visibility`, so it stays connected. After `display: none`, a busy chat first shows old messages. If the page opens with the sidebar hidden, chat loads once the sidebar is shown. Render chats sorted by channel name, so reordering the list never moves an iframe.
- Hide the sidebar with CSS too, and the Watch view while a layout is being edited, so that the chats inside stay loaded.
- Take `parent` from `location.hostname`. It then works on `localhost` and on GitHub Pages without configuration.

## State and saved data

One reducer owns everything that is saved. Layouts and streams are stored separately, so any saved layout works with any set of streams.

```ts
type LayoutNode =
  | { type: "slot"; id: string }
  | {
      type: "split";
      direction: "row" | "column";
      ratios: number[]; // one per child, adding up to 1
      children: LayoutNode[]; // two or more
    };

interface Layout {
  id: string;
  name: string;
  root: LayoutNode;
}

interface Stream {
  channel: string; // also its id
  offCanvas: boolean; // taken off the canvas by the user
  muted: boolean;
  volume: number; // 0 to 1
  paused: boolean;
  quality: string; // "" until the user picks one
}

interface AppState {
  streams: Stream[]; // list order, which is also slot order
  focusedChannel: string | null; // shown in the largest slot while set
  layouts: Layout[]; // the user's own; built-ins live in code
  activeLayoutId: string;
  layoutPicked: boolean; // false until the user chooses a layout
  chatChannel: string | null;
  sidebarOpen: boolean;
}
```

Slot numbers and parked streams are worked out from the list and the layout, never saved.

- Splitting a slot inside a split of the same direction adds a sibling instead of nesting, so three equal columns stay one split. Either way the new slot takes half of the selected one, and the other slots keep their size.
- Removing a slot from a two-child split replaces that split with the remaining child. If that leaves a split directly inside one of the same direction, the two merge.
- Removing a slot from a larger split shares its space among the rest of that split, in proportion.
- A divider stops when either side of it has 5% of the split left.
- Save under `multi-stream-viewer:v3`; v1 already uses the `v1` and `v2` keys.
- Rebuild saved data field by field on load and drop anything invalid. Channel names go into URLs, so check them against `^[a-z0-9_]{2,25}$`.
- On first load without v3 data, import channels in their v1 order, with volume, mute, quality and hidden streams as off, from `multi-stream-viewer:v2`. Paused streams come in playing. Save the result at once, so that it is imported only once. Never write to the old keys.
- If the browser refuses to save, say so in the sidebar.
- New streams start unmuted at 10% volume, as in v1.

## Code structure

Code is grouped by feature. Files in `layout/`, `state/` and `twitch/` contain no React, apart from the one hook.

```text
multi-stream-viewer/
├─ .claude/settings.json      blocks merging and pushing to main
├─ .github/
│  ├─ pull_request_template.md
│  └─ workflows/
│     ├─ check.yml            every pull request
│     └─ deploy.yml           pushes to main only
├─ .gitignore
├─ docs/DESIGN.md             this document
├─ src/
│  ├─ main.tsx
│  ├─ app.tsx                 wires state, canvas and sidebar together
│  ├─ layout/                 solve, edit operations, built-in layouts
│  ├─ state/                  reducer, slot rules, load and save
│  ├─ twitch/                 session, script loader, channel parser, hook
│  ├─ canvas/                 canvas and player host
│  ├─ sidebar/                picker, add form, stream row, chat, layout editor
│  └─ styles/                 colours and base styles
├─ e2e/                       Playwright tests and a fake Twitch script
├─ CLAUDE.md                  commands, hard rules, Twitch behaviour
├─ LICENSE
├─ README.md
├─ index.html
├─ package.json              with tsconfig.json, eslint.config.js and playwright.config.ts
└─ vite.config.ts
```

Unit tests sit beside the file they test, such as `solve.test.ts` next to `solve.ts`.

Create `.gitignore` before installing anything, because the first commit removes v1’s. It needs `node_modules/`, `dist/`, `test-results/`, `playwright-report/`, `*.tsbuildinfo` and `.claude/settings.local.json`.

The scripts are `dev`, `build`, `preview`, `test` (unit tests), `test:e2e` (Playwright) and `check` (everything).

## Branches, testing and release

v2 is built locally with a commit for each step, then reaches `main` as one squashed pull request. The owner tests every step before the next one starts.

```mermaid
flowchart TD
  build[Build a step on v2] --> commit[Check and commit]
  commit --> ok{Owner OK?}
  ok -- no --> fix[Fix it] --> commit
  ok -- yes --> done[Step done]
  done -- next step --> build
  done -- all 8 steps done --> pr[Draft pull request]
  pr --> checks[GitHub checks pass] --> merge[Owner merges] --> deploy[Pages redeploys]
```

The current site stays live until that merge. Use **Squash and merge**, so `main` gets a single commit while the pull request keeps the step-by-step history. Once v2 is live, each later change gets its own branch and pull request into `main`.

### Commit messages and pull request titles

Every commit message and pull request title follows [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): description`. Copy this section into `CLAUDE.md`.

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

### GitHub settings

Claude Code sets these up once with the owner’s `gh` login, as part of **Starting from an empty worktree** below. The rules live in the repository’s settings on GitHub, not in a committed file. They are created from this JSON:

```json
{
  "name": "Protect main",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [],
  "conditions": {
    "ref_name": {
      "include": ["refs/heads/main"],
      "exclude": []
    }
  },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [{ "context": "check" }]
      }
    }
  ]
}
```

- Changes to main need a pull request and a passing `check` job on an up-to-date branch. The branch cannot be deleted or force-pushed.
- Required approvals stay at 0. GitHub does not let anyone approve their own pull request, so requiring one would lock the owner out.
- The bypass list is empty, so the rules apply to the owner too.
- On GitHub Free, [rulesets need a public repository](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets).

Claude Code uses the owner’s login, so GitHub cannot tell the two apart. Three things keep the merge with the owner:

- Claude Code opens the pull request as a **draft**, which cannot be merged.
- The owner marks it ready after a final test.
- `.claude/settings.json` denies `gh pr merge`, `gh pr ready` and pushes to `main`, and asks before every `gh api` call. This guards against slips; it is not a hard security barrier, because the same login can also change the rules.

### Automated checks

`npm run check` runs the type check, lint, unit tests, build, then Playwright against the built site. It must pass before a step is committed. `check.yml` runs the same steps on GitHub for every pull request, as one job named `check`.

Playwright runs in Chromium only. Install it once locally with `npx playwright install chromium`, and in `check.yml` with `npx playwright install --with-deps chromium`.

Playwright swaps Twitch’s script for a fake one, so results do not depend on who is live. It must prove that:

- the canvas contains only player elements
- no other element is on top of any player, at its centre, edges and corners
- every slot is at least 400×300 and none overlap, for each built-in layout at three window sizes
- switching layout, reordering streams, toggling focus, editing a layout and hiding the sidebar create no new players or chats
- dragging a row diagonally moves it vertically only, and it stays inside the list
- streams with their order and settings, layouts and focus survive a reload

### The owner’s test

The fake script cannot show how real Twitch behaves, so the owner tests each step against live channels. Run these in the v2 folder:

```bash
npm ci
npm run build
npm run preview
```

Open the `localhost` address it prints. Use a normal, visible browser window, because background tabs block autoplay. Claude Code lists what to try after each step.

- **Steps 1 to 3** have nothing to watch. Claude Code reports the check results instead.
- **Step 4** needs one extra check: in a layout that scrolls, see whether a player that starts out of view begins playing once it is scrolled into view. It did in Claude Code’s own live test. Also check that a stream which was scrolled away plays again when it is back, and that streams play again after switching to another browser tab and back. If either stays stopped, tell Claude Code before moving on.
- **Step 8** needs v1’s saved data, which the browser keeps separately for the live site and `localhost`. On the live site, run `copy(localStorage.getItem("multi-stream-viewer:v2"))` in the browser console. On `localhost`, run `localStorage.removeItem("multi-stream-viewer:v3")`, then `localStorage.setItem("multi-stream-viewer:v2", '<paste>')`, and reload.

### Deploying

`deploy.yml` runs only on a push to `main`, which now means a merged pull request. It builds the site and publishes `dist/` to GitHub Pages. To undo a bad release, revert its pull request through a new one.

## Starting from an empty worktree

Branch `v2` from `main` and delete everything in its first commit. The folder is empty, but `v2` still shares history with `main`. A true orphan branch would not, and GitHub refuses a pull request between unrelated histories.

Claude Code does this whole section, starting in the existing `multi-stream-viewer` folder. It stops and asks if any step fails.

### 1. Check access

```bash
gh api user --jq .login
gh repo view --json visibility,viewerPermission,squashMergeAllowed
gh api 'repos/{owner}/{repo}/pages' --jq .build_type
```

The first command should print the account that matches this repository’s Git username. Do not use `gh auth` to check it: the owner’s `gh` wrapper picks the account per repository but does not cover `auth`. If the account is wrong, stop and ask the owner.

Expect a public repository that allows squash merging, `ADMIN` permission and a Pages build type of `workflow`. If the repository is private, ask the owner before changing anything.

### 2. Create the branch and folder

```bash
cd ~/GitHub/multi-stream-viewer
git fetch origin
git tag v1-final origin/main
git push origin v1-final
git worktree add --no-track -b v2 ../multi-stream-viewer-v2 origin/main

cd ../multi-stream-viewer-v2
git rm -r -q -- . ':!LICENSE'
git commit -m "chore: start v2 from an empty tree"
```

`LICENSE` stays because v2 reuses v1 code under the same licence.

### 3. Add this document

Save this document as `docs/DESIGN.md`. Then run:

```bash
git add docs/DESIGN.md
git commit -m "docs: add the v2 design"
```

### 4. Turn on the rules

The rules protect `main` only, so they do not affect work on `v2`. Save the JSON from **GitHub settings** to a temporary file outside the repository, use its path in the first command, and delete it afterwards.

```bash
gh api --method POST 'repos/{owner}/{repo}/rulesets' --input "<temporary file>"
gh api 'repos/{owner}/{repo}/rules/branches/main' --jq '.[].type'
```

The second command should list `deletion`, `non_fast_forward`, `pull_request` and `required_status_checks`.

Then make squash merges use the pull request’s title and description, instead of a list of commits:

```bash
gh api --method PATCH 'repos/{owner}/{repo}' -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY
```

### 5. Hand over

Stop here. The owner opens a new Claude Code session in `multi-stream-viewer-v2` for step 1 of the build.

Keep the old folder: it holds the Git data that the worktree depends on. After the release, run `git pull` there to bring it up to v2, delete the leftover \`.next\` and \`out\` folders, then remove the worktree and delete the `v2` branch.

## Build order

Build v2 in eight steps on the `v2` branch, committing each one locally. Step 9 opens the only pull request.

| # | Step | Done when |
| --- | --- | --- |
| 1 | Project setup: Vite, checks, both workflows, `CLAUDE.md`, pull request template | A blank page builds and `npm run check` passes |
| 2 | Layout engine: solver, edit operations, built-in layouts | Unit tests cover minimum sizes, rounding, splitting and removing |
| 3 | State: reducer, slot rules, focus, load and save | Every row of the slot rules table and every focus rule has a test |
| 4 | Players on the canvas, with the add form: bring over v1’s Twitch code, then review it | Added streams play in the right slots, the Playwright canvas checks pass, and the faults are fixed with tests |
| 5 | Sidebar: layout picker, stream controls, reordering, focus, status | Every control works on a live stream, and reordering streams or toggling focus reloads nothing |
| 6 | Chat | Switching chats and hiding the sidebar keep each chat connected |
| 7 | Layout editor | A user can build, name, save, edit and delete a layout by mouse or keyboard |
| 8 | Finish: v1 import, narrow windows, README | v1 streams appear on first load, and the README matches the app |
| 9 | Release: `v2` into `main`, as one squashed commit | The live site runs v2 and plays real streams |

### Instructions for Claude Code

- Read this document and `CLAUDE.md` before starting, and work on one step at a time.
- Work directly on `v2` in the worktree. Do not push or open a pull request before step 9.
- Finish a step with `npm run check`, then commit it as described under **Commit messages and pull request titles**.
- Tell the owner what changed and what to test against live Twitch, then stop. Commit any fixes on top until the owner approves the step.
- In step 9, push `v2`, open a draft pull request with a Conventional Commits title into `main` and stop. Do not mark it ready or merge it.
- If something here is wrong or cannot work, tell the owner and change this document in the same commit.

## Settled decisions

The owner has decided these. Do not reopen them during the build.

- Layouts are built by splitting slots in the sidebar editor.
- The sidebar list and the slots share one order.
- One chat shows at a time, with quick switching.
- v1’s Twitch code is the base, and is then reviewed and improved.
- v1 streams are imported once, on first load.
- The owner tests locally with `npm run preview`. There are no preview links.

* Commit messages and pull request titles follow Conventional Commits.
* Stream rows drag vertically only.
