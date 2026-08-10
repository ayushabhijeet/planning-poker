# Sprint Grooming

Real-time Fibonacci planning-poker app for grooming Jira tickets. One person creates a room and shares the room ID; participants join, vote per ticket (optionally timed), and the host reveals results — grouped by vote value with everyone's notes visible.

**Try it live: [planningpocker.online](https://planningpocker.online)**

All room state lives in server memory (no database). Rooms are deleted when the host closes them, or automatically after 30 minutes with nobody connected.

## Project layout

```
server/   Express + Socket.IO backend (TypeScript)
client/   React + Vite frontend (TypeScript)
```

In production the server serves the built client as static files — one process, one deployable unit.

## Prerequisites

- Node.js 20+ (this repo was built against Node 20; check with `node -v`).
  - **Note for macOS with an old system Node**: if `node -v` reports something ancient (e.g. v8), you likely have a stale `/usr/local/bin/node` from an old installer while a newer version is available separately (e.g. via Homebrew: `brew install node@20`). Either fix your `PATH` to prefer the newer install, or run `brew link --overwrite node@20`.

## Local development

Install dependencies once in each package:

```bash
cd server && npm install
cd ../client && npm install
cd .. && npm install   # root, for the `concurrently` dev script
```

Run both the API/WebSocket server and the Vite dev server together:

```bash
npm run dev
```

This starts the server on `http://localhost:3000` and the Vite dev server (with API/WebSocket proxying) on `http://localhost:5173`. Open the client URL in two separate browser windows/profiles to try the full multi-participant flow.

### Tests

```bash
npm test
```

Runs the Vitest suite for the room state machine (`roomStore`) and the vote-grouping/reveal logic (`voteGrouping`).

### Production build (and running it locally)

```bash
npm run build   # builds client/dist, then server/dist
npm start       # runs the built server, which also serves client/dist
```

Visit `http://localhost:3000`.

## Manual checklist for real-time flows

Automated tests cover the state machine; the actual multi-browser real-time behavior is easiest verified by hand:

1. Create a room in tab A, join it from tab B with a different name.
2. Try joining tab C with the same name as B (case-insensitive) — should be rejected.
3. Start a round with a timer from tab A; submit votes with notes from A and B; confirm each side only sees vote *counts* update until reveal.
4. Let the timer expire (or click "Reveal now" from the host) — confirm both tabs show the same grouped, sorted breakdown with notes, and correctly list anyone who didn't vote.
5. Click "Next ticket" from the host — confirm both tabs reset to the idle/start screen.
6. Refresh tab B mid-voting — confirm it reconnects as the same participant with its vote intact.
7. Close the room from tab A — confirm tab B is kicked out and the room ID no longer works.
