import { ROOM_ID_ALPHABET, ROOM_ID_LENGTH } from './config.js';
import type { Participant, ParticipantId, Room, Ticket } from './types.js';

export function recordMissedVotes(ticket: Ticket, participants: Map<ParticipantId, Participant>): void {
  for (const participant of participants.values()) {
    if (!participant.isObserver && !ticket.votes.has(participant.id)) {
      participant.missedVotes += 1;
    }
  }
}

export type RoomStoreErrorCode = 'room-not-found' | 'name-taken' | 'participant-not-found';

export class RoomStoreError extends Error {
  code: RoomStoreErrorCode;

  constructor(code: RoomStoreErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

function generateParticipantId(): ParticipantId {
  return `p_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export class RoomStore {
  private rooms = new Map<string, Room>();

  private generateRoomId(): string {
    let id: string;
    do {
      id = Array.from({ length: ROOM_ID_LENGTH }, () =>
        ROOM_ID_ALPHABET[Math.floor(Math.random() * ROOM_ID_ALPHABET.length)],
      ).join('');
    } while (this.rooms.has(id));
    return id;
  }

  private requireRoom(roomId: string): Room {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new RoomStoreError('room-not-found', `Room ${roomId} does not exist`);
    }
    return room;
  }

  private findParticipantByName(room: Room, name: string): Participant | undefined {
    const normalized = name.trim().toLowerCase();
    return Array.from(room.participants.values()).find(
      (participant) => participant.name.trim().toLowerCase() === normalized,
    );
  }

  createRoom(hostName: string, now: number, isObserver = false): { room: Room; participantId: ParticipantId } {
    const participantId = generateParticipantId();
    const host: Participant = {
      id: participantId,
      name: hostName,
      socketId: null,
      connected: true,
      missedVotes: 0,
      isObserver,
    };

    const room: Room = {
      id: this.generateRoomId(),
      hostId: participantId,
      participants: new Map([[participantId, host]]),
      currentTicket: null,
      createdAt: now,
      emptySince: null,
    };

    this.rooms.set(room.id, room);
    return { room, participantId };
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  joinRoom(
    roomId: string,
    name: string,
    now: number,
    isObserver = false,
  ): { room: Room; participantId: ParticipantId } {
    const room = this.requireRoom(roomId);

    const existing = this.findParticipantByName(room, name);
    if (existing) {
      if (existing.connected) {
        throw new RoomStoreError('name-taken', `Name "${name}" is already in use in this room`);
      }
      // Same name, currently disconnected: treat this as reclaiming that
      // identity (e.g. they lost their local session and came back) rather
      // than permanently locking out a name nobody is actively using. Their
      // existing role (observer or not) carries over unchanged.
      existing.connected = true;
      room.emptySince = null;
      return { room, participantId: existing.id };
    }

    const participantId = generateParticipantId();
    room.participants.set(participantId, {
      id: participantId,
      name,
      socketId: null,
      connected: true,
      missedVotes: 0,
      isObserver,
    });
    room.emptySince = null;
    void now;

    return { room, participantId };
  }

  rejoinParticipant(roomId: string, participantId: ParticipantId, now: number): Room {
    const room = this.requireRoom(roomId);
    const participant = room.participants.get(participantId);
    if (!participant) {
      throw new RoomStoreError('participant-not-found', `Participant ${participantId} is not in room ${roomId}`);
    }
    participant.connected = true;
    room.emptySince = null;
    void now;
    return room;
  }

  disconnectParticipant(roomId: string, participantId: ParticipantId, now: number): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const participant = room.participants.get(participantId);
    if (participant) {
      participant.connected = false;
    }

    const anyoneConnected = Array.from(room.participants.values()).some((p) => p.connected);
    if (!anyoneConnected && room.emptySince === null) {
      room.emptySince = now;
    }
  }

  leaveRoom(roomId: string, participantId: ParticipantId, now: number): Room | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;

    room.participants.delete(participantId);

    const anyoneConnected = Array.from(room.participants.values()).some((p) => p.connected);
    if (!anyoneConnected && room.emptySince === null) {
      room.emptySince = now;
    }

    return room;
  }

  deleteRoom(roomId: string): void {
    this.rooms.delete(roomId);
  }

  sweepEmptyRooms(now: number, ttlMs: number): string[] {
    const deletedIds: string[] = [];
    for (const room of this.rooms.values()) {
      if (room.emptySince !== null && now - room.emptySince >= ttlMs) {
        deletedIds.push(room.id);
      }
    }
    for (const id of deletedIds) {
      this.rooms.delete(id);
    }
    return deletedIds;
  }
}
