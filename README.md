# Multi Stream Viewer

Multi Stream Viewer is a browser-based Twitch multiview workspace for watching and managing several live channels at the same time. It arranges your streams for you or lets you place each window yourself, keeps one chat panel alongside, and restores everything when you come back. The app is built with Next.js and exports as a static site, so it can be hosted without a backend.

> **Disclaimer**: Most of this project was generated using AI, with minor human review and adjustments.

## Features

- **Three layouts.** Grid fills the space with even tiles, Focus makes the selected stream large with the rest beside or below it, and Free lets you drag, resize and overlap windows.
- **Controls for every stream** in the sidebar: play, mute, volume, quality, solo, reload and hide, plus mute all and pause all.
- **Clear sound cues.** An amber edge marks each stream you can hear, and violet marks the selected one.
- **One chat panel** that switches between streams. Chats load when first opened and then stay connected.
- **Add channels** by name or by any twitch.tv link, several at once.
- **Saved in your browser.** There is no account or backend.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server |
| `npm run check` | Runs the typecheck, lint and unit tests |
| `npm test` | Runs the unit tests only |
| `npm run build` | Exports the static site to `out/` |
| `npm run preview` | Serves `out/` locally |

## Hosting

Pushing to `main` checks, builds and deploys to GitHub Pages. To host it elsewhere, serve the contents of `out/` from any static host over HTTPS, which Twitch requires everywhere except `localhost`. If the site lives in a subfolder, set `PAGES_BASE_PATH` (such as `/streams`) when building.

Twitch only loads inside pages whose hostname it is told about. The app passes the current hostname by itself. Set `NEXT_PUBLIC_TWITCH_PARENTS` (comma-separated) at build time only if you embed the app inside another site, and list that site's hostname.

## Stack

Next.js 16 (static export), React 19 with the React Compiler, TypeScript, SCSS modules, `react-rnd` for dragging and resizing, and Vitest. Video uses Twitch's official embed script.
