# Sprint Grooming

Real-time Fibonacci planning-poker app for grooming Jira tickets. One person creates a room and shares the room ID; participants join, vote per ticket (optionally timed), and the host reveals results — grouped by vote value with everyone's notes visible.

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

## Deploying to Render (free)

For light/occasional usage this is the cheapest option — $0/month, no card required. The repo already includes `render.yaml`, so Render just needs to be pointed at it:

1. Push the repo to GitHub (already done if you're reading this from `github.com/ayushabhijeet/planning-poker`).
2. On [render.com](https://render.com), sign in with GitHub and authorize it to access the repo.
3. Click **New +** → **Blueprint**, select this repo. Render reads `render.yaml` and provisions a free Web Service (`planning-poker`) automatically — no manual build/start command entry needed.
4. Wait for the first build to finish, then open the assigned `https://planning-poker-xxxx.onrender.com` URL.

Notes:

- Free-tier services sleep after ~15 minutes with no traffic; the next request wakes it up, which takes roughly 30-50 seconds. Fine for scheduled grooming sessions — just expect a short delay if the first person joins after a long gap.
- Azure's free App Service tier was considered and ruled out for this app specifically: it caps Linux apps at **5 concurrent WebSocket connections**, which real usage with multiple rooms will exceed. Render's free tier has no such cap.
- To redeploy after code changes, just push to `master` — Render auto-deploys on push.

## Deploying to Azure (manual, minimal footprint, ~$12-13/month)

This app needs exactly **one Azure resource group with one App Service Plan and one Web App** — no database, no Redis, no SignalR service. Because state lives in server memory, the Web App must run as a **single instance** (do not enable autoscale).

Note on cost: a Basic B1 Linux App Service Plan is ~$0.017/hour (~$12.40/month if left running continuously). Stopping the Web App does **not** stop this charge — Azure only stops billing once the App Service Plan itself is deleted — so there's no simple way to pay only for the hours you actually use without scripting a full teardown/redeploy around every session. If your usage is light and occasional, Render's free tier (above) is cheaper and simpler.

Set a few variables and run through this once (replace `<...>` placeholders — the Web App name must be globally unique since it becomes `<name>.azurewebsites.net`):

```bash
RESOURCE_GROUP="grooming-rg"
LOCATION="eastus"
PLAN_NAME="grooming-plan"
APP_NAME="<your-unique-app-name>"

az login

az group create --name "$RESOURCE_GROUP" --location "$LOCATION"

az appservice plan create \
  --name "$PLAN_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --sku B1 \
  --is-linux

az webapp create \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --plan "$PLAN_NAME" \
  --runtime "NODE:20-lts"

# Required for Socket.IO, and to keep the single always-on instance from idling
az webapp config set --resource-group "$RESOURCE_GROUP" --name "$APP_NAME" \
  --web-sockets-enabled true --always-on true

az webapp config set --resource-group "$RESOURCE_GROUP" --name "$APP_NAME" \
  --startup-file "node server/dist/index.js"

az webapp config appsettings set --resource-group "$RESOURCE_GROUP" --name "$APP_NAME" \
  --settings NODE_ENV=production
```

Build locally, then package and deploy:

```bash
npm run build                       # builds client/dist and server/dist
cd server && npm ci --omit=dev && cd ..   # lean production node_modules for the server

# Zip the pieces actually needed at runtime: server/dist, server/node_modules,
# server/package.json, and client/dist (which server/dist/index.js serves).
zip -r app.zip server/dist server/node_modules server/package.json client/dist

az webapp deploy \
  --resource-group "$RESOURCE_GROUP" \
  --name "$APP_NAME" \
  --src-path app.zip \
  --type zip
```

Verify:

```bash
curl https://$APP_NAME.azurewebsites.net/api/health
```

Then open `https://$APP_NAME.azurewebsites.net` from two separate real browsers and run through the manual checklist above over the internet.

To redeploy after code changes, repeat the build/zip/`az webapp deploy` steps.

To tear everything down (stop paying for it) once you're done:

```bash
az group delete --name "$RESOURCE_GROUP" --yes
```
