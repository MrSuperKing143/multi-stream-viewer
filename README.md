# Multi-stream viewer

Watch several Twitch streams at once, in a layout you build yourself. It is a static page with no account and no backend, and it remembers your streams and layouts in your browser.

> **Disclaimer**: Most of this project was generated using AI, with minor human review and adjustments.

## Features

- **Nothing but video on the canvas.** Every control is in the sidebar, which you can hide.
- **Your own layouts.** Start from a built-in layout or a single slot, split it right or down, and drag the dividers. Slots never overlap, and never get smaller than the 400 × 300 pixels Twitch needs. If a layout does not fit your window, the canvas scrolls.
- **An automatic layout** that follows the number of streams until you pick one.
- **One order for everything.** The sidebar list fills the slots from the top. Drag a stream to move it, or focus it to put it in the largest slot.
- **Controls for every stream:** play, mute, volume, quality, solo, reload and taking it off the canvas, plus mute all and pause all. Amber marks the streams you can hear.
- **Chat** for one stream at a time. Click a stream’s name to open its chat. Chats you have opened stay connected.
- **Add channels** by name or by twitch.tv link, several at once.

Streams saved by version 1 are imported the first time you open this version.

It works best in a desktop browser. In a window under 900 pixels wide, the sidebar moves below the streams.

## Run it locally

You need Node 24.

```bash
npm ci
npm run dev
```

Then open the address it prints.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server |
| `npm run check` | Runs the type check, lint, unit tests, build and browser tests, the same as CI |
| `npm test` | Runs the unit tests |
| `npm run build` | Builds the static site into `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run test:e2e` | Runs the browser tests against `dist/` |

The browser tests need `npx playwright install chromium` once.

## Hosting

Every push to `main` builds the site and deploys it to GitHub Pages.

To host it elsewhere, serve `dist/` from any static host, at any path. Use HTTPS, which Twitch requires everywhere except on `localhost`.

## How it works

It uses Vite, React, TypeScript and CSS modules, with Twitch’s own embedded player and chat. [docs/DESIGN.md](docs/DESIGN.md) explains the design, and [CLAUDE.md](CLAUDE.md) lists the rules for changing the code.

## Licence

See [LICENSE](LICENSE).
