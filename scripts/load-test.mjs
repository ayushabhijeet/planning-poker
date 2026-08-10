import { io } from 'socket.io-client';

const URL = process.env.LOAD_TEST_URL ?? 'https://planningpocker.online';
const NUM_USERS = process.env.LOAD_TEST_USERS ? Number(process.env.LOAD_TEST_USERS) : 35;
const VOTE_VALUES = ['1', '2', '3', '5', '8', '13', '?'];

function ack(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function waitFor(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

function stats(label, samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  console.log(
    `${label}: n=${sorted.length} min=${sorted[0]}ms max=${sorted[sorted.length - 1]}ms avg=${Math.round(sum / sorted.length)}ms p95=${sorted[Math.floor(sorted.length * 0.95)]}ms`,
  );
}

async function main() {
  console.log(`Load test target: ${URL}`);
  console.log(`Simulating 1 room with ${NUM_USERS} concurrent users\n`);

  const t0 = Date.now();
  const sockets = Array.from({ length: NUM_USERS }, () => io(URL, { transports: ['websocket'] }));

  const connectErrors = [];
  sockets.forEach((s, i) => s.on('connect_error', (err) => connectErrors.push({ i, message: err.message })));

  const connectTimes = await Promise.all(
    sockets.map(
      (s) =>
        new Promise((resolve) => {
          const start = Date.now();
          s.once('connect', () => resolve(Date.now() - start));
        }),
    ),
  );
  console.log(`All ${NUM_USERS} sockets connected. Connect errors: ${connectErrors.length}`);
  stats('Connect time', connectTimes);

  const host = sockets[0];
  const createStart = Date.now();
  const createRes = await ack(host, 'create-room', { hostName: 'LoadTest-Host' });
  if (!createRes.ok) throw new Error('create-room failed: ' + JSON.stringify(createRes));
  const roomId = createRes.roomId;
  console.log(`\nRoom created (${Date.now() - createStart}ms): ${roomId}`);

  const joinTimes = [];
  const joinFailures = [];
  const joinResults = await Promise.all(
    sockets.slice(1).map(async (s, i) => {
      const start = Date.now();
      const res = await ack(s, 'join-room', { roomId, name: `User${i + 1}` });
      joinTimes.push(Date.now() - start);
      if (!res.ok) joinFailures.push({ user: i + 1, res });
      return res;
    }),
  );
  console.log(`\nJoin phase: ${joinResults.length} attempted, ${joinFailures.length} failed`);
  stats('Join round-trip', joinTimes);
  if (joinFailures.length) console.log('Failures:', JSON.stringify(joinFailures));

  await new Promise((r) => setTimeout(r, 500));

  const roundStartedPromises = sockets.map(
    (s) => new Promise((resolve) => s.once('round-started', () => resolve(Date.now()))),
  );
  const tStartRound = Date.now();
  host.emit('start-round', { title: 'Load test ticket', timerSeconds: null });
  const roundStartedTimes = await Promise.all(roundStartedPromises);
  stats('round-started propagation', roundStartedTimes.map((t) => t - tStartRound));

  const allVotedPromise = new Promise((resolve) => {
    host.on('vote-count-updated', (payload) => {
      if (payload.votedParticipantIds.length >= NUM_USERS) resolve(Date.now());
    });
  });
  const tVoteStart = Date.now();
  sockets.forEach((s, i) => {
    const value = VOTE_VALUES[Math.floor(Math.random() * VOTE_VALUES.length)];
    s.emit('submit-vote', { value, note: `note from user ${i}` });
  });
  const tAllVoted = await allVotedPromise;
  console.log(`\nAll ${NUM_USERS} votes registered in ${tAllVoted - tVoteStart}ms`);

  const revealPromises = sockets.map(
    (s) => new Promise((resolve) => s.once('round-revealed', () => resolve(Date.now()))),
  );
  const tRevealStart = Date.now();
  host.emit('reveal-round');
  const revealTimes = await Promise.all(revealPromises);
  stats('round-revealed propagation', revealTimes.map((t) => t - tRevealStart));

  host.emit('close-room');
  await new Promise((r) => setTimeout(r, 300));
  sockets.forEach((s) => s.disconnect());

  console.log(`\nTotal wall time: ${Date.now() - t0}ms`);
  console.log('LOAD TEST COMPLETE');
  process.exit(0);
}

main().catch((err) => {
  console.error('LOAD TEST FAILED:', err);
  process.exit(1);
});
