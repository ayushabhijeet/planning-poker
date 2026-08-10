import type { Server, Socket } from 'socket.io';
import { AUTO_REVEAL_GRACE_MS, MAX_NOTE_LENGTH, TIMER_OPTIONS, VOTE_VALUES } from './config.js';
import { RoomStore, RoomStoreError, recordMissedVotes } from './roomStore.js';
import { buildRevealPayload } from './voteGrouping.js';
import type {
  AckResponse,
  CreateRoomPayload,
  JoinRoomPayload,
  ParticipantId,
  RejoinRoomPayload,
  Room,
  RoomStateSnapshot,
  StartRoundPayload,
  SubmitVotePayload,
  Ticket,
  TicketView,
} from './types.js';

function ticketView(ticket: Ticket | null, participants: Room['participants'], viewerId: ParticipantId): TicketView | null {
  if (!ticket) return null;
  return {
    title: ticket.title,
    timerSeconds: ticket.timerSeconds,
    timerEndsAt: ticket.timerEndsAt,
    status: ticket.status,
    votedParticipantIds: Array.from(ticket.votes.keys()),
    myVote: ticket.votes.get(viewerId) ?? null,
    reveal: ticket.status === 'revealed' ? buildRevealPayload(ticket, participants) : null,
  };
}

function serializeRoomState(room: Room, viewerId: ParticipantId): RoomStateSnapshot {
  return {
    roomId: room.id,
    hostId: room.hostId,
    you: viewerId,
    participants: Array.from(room.participants.values()).map((p) => ({
      id: p.id,
      name: p.name,
      connected: p.connected,
      isHost: p.id === room.hostId,
      missedVotes: p.missedVotes,
      isObserver: p.isObserver,
    })),
    ticket: ticketView(room.currentTicket, room.participants, viewerId),
  };
}

function fail(code: string, message: string): { ok: false; code: string; message: string } {
  return { ok: false, code, message };
}

export function registerSocketHandlers(io: Server, roomStore: RoomStore): void {
  const roomTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function clearRoomTimer(roomId: string): void {
    const timer = roomTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      roomTimers.delete(roomId);
    }
  }

  function broadcastParticipants(room: Room): void {
    io.to(room.id).emit(
      'participants-updated',
      Array.from(room.participants.values()).map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        isHost: p.id === room.hostId,
        missedVotes: p.missedVotes,
        isObserver: p.isObserver,
      })),
    );
  }

  function revealTicket(room: Room): void {
    const ticket = room.currentTicket;
    if (!ticket || ticket.status !== 'voting') return;
    ticket.status = 'revealed';
    recordMissedVotes(ticket, room.participants);
    clearRoomTimer(room.id);
    io.to(room.id).emit('round-revealed', buildRevealPayload(ticket, room.participants));
    broadcastParticipants(room);
  }

  function scheduleAutoReveal(room: Room, ticket: Ticket, timerSeconds: number): void {
    const timer = setTimeout(() => {
      const currentRoom = roomStore.getRoom(room.id);
      if (!currentRoom || currentRoom.currentTicket !== ticket) return;
      revealTicket(currentRoom);
    }, timerSeconds * 1000 + AUTO_REVEAL_GRACE_MS);
    roomTimers.set(room.id, timer);
  }

  io.on('connection', (socket: Socket) => {
    let currentRoomId: string | null = null;
    let currentParticipantId: ParticipantId | null = null;

    function requireHost(room: Room): boolean {
      if (currentParticipantId !== room.hostId) {
        socket.emit('error', { code: 'not-host', message: 'Only the host can do that' });
        return false;
      }
      return true;
    }

    function currentRoom(): Room | null {
      if (!currentRoomId) return null;
      return roomStore.getRoom(currentRoomId) ?? null;
    }

    socket.on('create-room', (payload: CreateRoomPayload, callback: (res: AckResponse<{ roomId: string; participantId: string; roomState: RoomStateSnapshot }>) => void) => {
      const hostName = (payload?.hostName ?? '').trim();
      if (!hostName) {
        callback(fail('invalid-name', 'Name is required'));
        return;
      }

      const { room, participantId } = roomStore.createRoom(hostName, Date.now(), Boolean(payload?.asObserver));
      const participant = room.participants.get(participantId);
      if (participant) participant.socketId = socket.id;

      currentRoomId = room.id;
      currentParticipantId = participantId;
      socket.join(room.id);

      callback({ ok: true, roomId: room.id, participantId, roomState: serializeRoomState(room, participantId) });
    });

    socket.on('join-room', (payload: JoinRoomPayload, callback: (res: AckResponse<{ participantId: string; roomState: RoomStateSnapshot }>) => void) => {
      const name = (payload?.name ?? '').trim();
      if (!name) {
        callback(fail('invalid-name', 'Name is required'));
        return;
      }

      try {
        const { room, participantId } = roomStore.joinRoom(payload.roomId, name, Date.now(), Boolean(payload?.asObserver));
        const participant = room.participants.get(participantId);
        if (participant) participant.socketId = socket.id;

        currentRoomId = room.id;
        currentParticipantId = participantId;
        socket.join(room.id);

        broadcastParticipants(room);
        callback({ ok: true, participantId, roomState: serializeRoomState(room, participantId) });
      } catch (err) {
        if (err instanceof RoomStoreError) {
          callback(fail(err.code, err.message));
        } else {
          callback(fail('unknown-error', 'Something went wrong'));
        }
      }
    });

    socket.on('rejoin-room', (payload: RejoinRoomPayload, callback: (res: AckResponse<{ roomState: RoomStateSnapshot }>) => void) => {
      try {
        const room = roomStore.rejoinParticipant(payload.roomId, payload.participantId, Date.now());
        const participant = room.participants.get(payload.participantId);
        if (participant) participant.socketId = socket.id;

        currentRoomId = room.id;
        currentParticipantId = payload.participantId;
        socket.join(room.id);

        broadcastParticipants(room);
        callback({ ok: true, roomState: serializeRoomState(room, payload.participantId) });
      } catch (err) {
        if (err instanceof RoomStoreError) {
          callback(fail(err.code, err.message));
        } else {
          callback(fail('unknown-error', 'Something went wrong'));
        }
      }
    });

    socket.on('start-round', (payload: StartRoundPayload) => {
      const room = currentRoom();
      if (!room || !currentParticipantId) return;
      if (!requireHost(room)) return;

      const title = (payload?.title ?? '').trim();
      if (!title) {
        socket.emit('error', { code: 'invalid-title', message: 'Ticket title is required' });
        return;
      }
      if (!(TIMER_OPTIONS as readonly (number | null)[]).includes(payload?.timerSeconds ?? null)) {
        socket.emit('error', { code: 'invalid-timer', message: 'Invalid timer option' });
        return;
      }

      const now = Date.now();
      const timerSeconds = payload.timerSeconds ?? null;
      const ticket: Ticket = {
        title,
        timerSeconds,
        timerEndsAt: timerSeconds ? now + timerSeconds * 1000 : null,
        status: 'voting',
        votes: new Map(),
      };
      room.currentTicket = ticket;
      clearRoomTimer(room.id);

      io.to(room.id).emit('round-started', {
        title: ticket.title,
        timerSeconds: ticket.timerSeconds,
        timerEndsAt: ticket.timerEndsAt,
      });
      io.to(room.id).emit('vote-count-updated', { votedParticipantIds: [] });

      if (timerSeconds) {
        scheduleAutoReveal(room, ticket, timerSeconds);
      }
    });

    socket.on('submit-vote', (payload: SubmitVotePayload) => {
      const room = currentRoom();
      if (!room || !currentParticipantId) return;
      if (room.participants.get(currentParticipantId)?.isObserver) {
        socket.emit('error', { code: 'observers-cannot-vote', message: 'Observers cannot submit votes' });
        return;
      }
      const ticket = room.currentTicket;
      if (!ticket || ticket.status !== 'voting') {
        socket.emit('error', { code: 'no-active-round', message: 'No round is currently open for voting' });
        return;
      }
      if (!VOTE_VALUES.includes(payload?.value as (typeof VOTE_VALUES)[number])) {
        socket.emit('error', { code: 'invalid-vote', message: 'Invalid vote value' });
        return;
      }

      const note = (payload.note ?? '').slice(0, MAX_NOTE_LENGTH);
      ticket.votes.set(currentParticipantId, { value: payload.value as (typeof VOTE_VALUES)[number], note });

      io.to(room.id).emit('vote-count-updated', { votedParticipantIds: Array.from(ticket.votes.keys()) });
    });

    socket.on('reveal-round', () => {
      const room = currentRoom();
      if (!room) return;
      if (!requireHost(room)) return;
      revealTicket(room);
    });

    socket.on('next-ticket', () => {
      const room = currentRoom();
      if (!room) return;
      if (!requireHost(room)) return;

      room.currentTicket = null;
      clearRoomTimer(room.id);
      io.to(room.id).emit('round-cleared');
    });

    socket.on('close-room', () => {
      const room = currentRoom();
      if (!room) return;
      if (!requireHost(room)) return;

      clearRoomTimer(room.id);
      io.to(room.id).emit('room-closed');
      io.in(room.id).socketsLeave(room.id);
      roomStore.deleteRoom(room.id);
    });

    socket.on('leave-room', () => {
      const room = currentRoom();
      if (!room || !currentParticipantId) return;

      if (currentParticipantId === room.hostId) {
        socket.emit('error', { code: 'host-cannot-leave', message: 'Close the room instead of leaving it' });
        return;
      }

      room.currentTicket?.votes.delete(currentParticipantId);
      const leftRoomId = room.id;
      roomStore.leaveRoom(leftRoomId, currentParticipantId, Date.now());
      socket.leave(leftRoomId);

      currentRoomId = null;
      currentParticipantId = null;

      const updatedRoom = roomStore.getRoom(leftRoomId);
      if (updatedRoom) {
        broadcastParticipants(updatedRoom);
        if (updatedRoom.currentTicket?.status === 'voting') {
          io.to(leftRoomId).emit('vote-count-updated', {
            votedParticipantIds: Array.from(updatedRoom.currentTicket.votes.keys()),
          });
        }
      }
    });

    socket.on('disconnect', () => {
      if (!currentRoomId || !currentParticipantId) return;

      const room = roomStore.getRoom(currentRoomId);
      const participant = room?.participants.get(currentParticipantId);
      // A page refresh races the old tab's socket closing against the new
      // tab's socket reconnecting. If a newer connection has already taken
      // over this participant, this disconnect event is stale — ignore it
      // rather than incorrectly flipping a live participant back to offline.
      if (participant && participant.socketId !== socket.id) return;

      roomStore.disconnectParticipant(currentRoomId, currentParticipantId, Date.now());
      const updatedRoom = roomStore.getRoom(currentRoomId);
      if (updatedRoom) broadcastParticipants(updatedRoom);
    });
  });
}

export function startCleanupSweep(roomStore: RoomStore, intervalMs: number, ttlMs: number): ReturnType<typeof setInterval> {
  return setInterval(() => {
    roomStore.sweepEmptyRooms(Date.now(), ttlMs);
  }, intervalMs);
}
