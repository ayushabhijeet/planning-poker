import { describe, expect, it } from 'vitest';
import { RoomStore, RoomStoreError } from '../src/roomStore.js';

const T0 = 1_700_000_000_000;

describe('RoomStore.createRoom', () => {
  it('creates a room with the host as its sole connected participant', () => {
    const store = new RoomStore();

    const { room, participantId } = store.createRoom('Alice', T0);

    expect(room.hostId).toBe(participantId);
    expect(room.participants.size).toBe(1);
    const host = room.participants.get(participantId);
    expect(host?.name).toBe('Alice');
    expect(host?.connected).toBe(true);
    expect(room.currentTicket).toBeNull();
  });

  it('generates a room id findable via getRoom', () => {
    const store = new RoomStore();

    const { room } = store.createRoom('Alice', T0);

    expect(store.getRoom(room.id)).toBe(room);
  });
});

describe('RoomStore.joinRoom', () => {
  it('adds a second participant to an existing room', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    const { participantId } = store.joinRoom(room.id, 'Bob', T0);

    expect(room.participants.size).toBe(2);
    expect(room.participants.get(participantId)?.name).toBe('Bob');
  });

  it('throws room-not-found for an unknown room id', () => {
    const store = new RoomStore();

    expect(() => store.joinRoom('NOPE00', 'Bob', T0)).toThrow(RoomStoreError);
    try {
      store.joinRoom('NOPE00', 'Bob', T0);
    } catch (err) {
      expect((err as RoomStoreError).code).toBe('room-not-found');
    }
  });

  it('throws name-taken when the name belongs to a currently connected participant (case-insensitive)', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    expect(() => store.joinRoom(room.id, 'alice', T0)).toThrow(RoomStoreError);
    try {
      store.joinRoom(room.id, 'alice', T0);
    } catch (err) {
      expect((err as RoomStoreError).code).toBe('name-taken');
    }
  });

  it('reclaims a disconnected participant\'s identity when someone joins with their name again', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);
    const { participantId: bobId } = store.joinRoom(room.id, 'Bob', T0);
    store.disconnectParticipant(room.id, bobId, T0 + 1000);

    const { participantId: rejoinedId } = store.joinRoom(room.id, 'bob', T0 + 2000);

    expect(rejoinedId).toBe(bobId);
    expect(room.participants.size).toBe(2);
    expect(room.participants.get(bobId)?.connected).toBe(true);
    expect(room.participants.get(hostId)?.connected).toBe(true);
  });
});

describe('RoomStore disconnect/rejoin lifecycle', () => {
  it('marks a participant disconnected but keeps their slot', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);
    const { participantId: bobId } = store.joinRoom(room.id, 'Bob', T0);

    store.disconnectParticipant(room.id, bobId, T0);

    expect(room.participants.get(bobId)?.connected).toBe(false);
    expect(room.participants.has(bobId)).toBe(true);
    expect(room.participants.get(hostId)?.connected).toBe(true);
  });

  it('stamps emptySince only once the last connected participant disconnects', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);
    const { participantId: bobId } = store.joinRoom(room.id, 'Bob', T0);

    store.disconnectParticipant(room.id, hostId, T0 + 1000);
    expect(room.emptySince).toBeNull();

    store.disconnectParticipant(room.id, bobId, T0 + 2000);
    expect(room.emptySince).toBe(T0 + 2000);
  });

  it('clears emptySince when a participant rejoins', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);
    store.disconnectParticipant(room.id, hostId, T0 + 1000);
    expect(room.emptySince).toBe(T0 + 1000);

    store.rejoinParticipant(room.id, hostId, T0 + 2000);

    expect(room.emptySince).toBeNull();
    expect(room.participants.get(hostId)?.connected).toBe(true);
  });

  it('throws room-not-found when rejoining a room that no longer exists', () => {
    const store = new RoomStore();

    expect(() => store.rejoinParticipant('NOPE00', 'anyone', T0)).toThrow(RoomStoreError);
  });

  it('throws participant-not-found when the room exists but the participant id is unknown', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    expect(() => store.rejoinParticipant(room.id, 'ghost', T0)).toThrow(RoomStoreError);
    try {
      store.rejoinParticipant(room.id, 'ghost', T0);
    } catch (err) {
      expect((err as RoomStoreError).code).toBe('participant-not-found');
    }
  });
});

describe('RoomStore.deleteRoom', () => {
  it('removes the room immediately', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    store.deleteRoom(room.id);

    expect(store.getRoom(room.id)).toBeUndefined();
  });
});

describe('RoomStore.sweepEmptyRooms', () => {
  it('deletes rooms whose emptySince exceeds the ttl, leaves others', () => {
    const store = new RoomStore();
    const { room: staleRoom, participantId: staleHostId } = store.createRoom('Alice', T0);
    const { room: freshRoom, participantId: freshHostId } = store.createRoom('Carol', T0);
    const ttlMs = 10_000;

    store.disconnectParticipant(staleRoom.id, staleHostId, T0);
    store.disconnectParticipant(freshRoom.id, freshHostId, T0 + ttlMs);

    const deletedIds = store.sweepEmptyRooms(T0 + ttlMs + 1, ttlMs);

    expect(deletedIds).toEqual([staleRoom.id]);
    expect(store.getRoom(staleRoom.id)).toBeUndefined();
    expect(store.getRoom(freshRoom.id)).toBe(freshRoom);
  });

  it('does not delete rooms that still have connected participants', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    const deletedIds = store.sweepEmptyRooms(T0 + 999_999, 1);

    expect(deletedIds).toEqual([]);
    expect(store.getRoom(room.id)).toBe(room);
  });
});
