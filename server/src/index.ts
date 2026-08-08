import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { CLEANUP_SWEEP_INTERVAL_MS, ROOM_EMPTY_TTL_MS } from './config.js';
import { RoomStore } from './roomStore.js';
import { registerSocketHandlers, startCleanupSweep } from './socketHandlers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: process.env.NODE_ENV === 'production' ? undefined : { origin: '*' },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

const roomStore = new RoomStore();
registerSocketHandlers(io, roomStore);
startCleanupSweep(roomStore, CLEANUP_SWEEP_INTERVAL_MS, ROOM_EMPTY_TTL_MS);

httpServer.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
