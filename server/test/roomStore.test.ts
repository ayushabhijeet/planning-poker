import { describe, expect, it } from 'vitest';
import { RoomStore, RoomStoreError, recordMissedVotes } from '../src/roomStore.js';
import type { Participant, Ticket } from '../src/types.js';

function participant(id: string, name: string, isObserver = false): Participant {
  return { id, name, socketId: null, connected: true, missedVotes: 0, isObserver };
}

function votingTicket(votes: Array<[string, string]>): Ticket {
  return {
    title: 'Sample',
    timerSeconds: null,
    timerEndsAt: null,
    status: 'voting',
    votes: new Map(votes.map(([id, value]) => [id, { value: value as never, note: '' }])),
  };
}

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

  it('creates a non-observer host by default', () => {
    const store = new RoomStore();

    const { room, participantId } = store.createRoom('Alice', T0);

    expect(room.participants.get(participantId)?.isObserver).toBe(false);
  });

  it('creates the host as an observer when requested', () => {
    const store = new RoomStore();

    const { room, participantId } = store.createRoom('Alice', T0, true);

    expect(room.participants.get(participantId)?.isObserver).toBe(true);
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

  it('joins as a non-observer by default', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    const { participantId } = store.joinRoom(room.id, 'Bob', T0);

    expect(room.participants.get(participantId)?.isObserver).toBe(false);
  });

  it('joins as an observer when requested', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);

    const { participantId } = store.joinRoom(room.id, 'Bob', T0, true);

    expect(room.participants.get(participantId)?.isObserver).toBe(true);
  });

  it('reclaiming an identity keeps its existing observer status regardless of the new join flag', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);
    const { participantId: bobId } = store.joinRoom(room.id, 'Bob', T0, true);
    store.disconnectParticipant(room.id, bobId, T0 + 1000);

    store.joinRoom(room.id, 'bob', T0 + 2000, false);

    expect(room.participants.get(bobId)?.isObserver).toBe(true);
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

describe('recordMissedVotes', () => {
  it('increments missedVotes for participants who did not vote', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Bob')],
    ]);
    const ticket = votingTicket([['p1', '5']]);

    recordMissedVotes(ticket, participants);

    expect(participants.get('p1')?.missedVotes).toBe(0);
    expect(participants.get('p2')?.missedVotes).toBe(1);
  });

  it('does not increment observers, since they are never expected to vote', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Carol', true)],
    ]);
    const ticket = votingTicket([['p1', '5']]);

    recordMissedVotes(ticket, participants);

    expect(participants.get('p2')?.missedVotes).toBe(0);
  });

  it('accumulates across multiple reveals', () => {
    const participants = new Map([['p1', participant('p1', 'Alice')]]);
    const ticket = votingTicket([]);

    recordMissedVotes(ticket, participants);
    recordMissedVotes(ticket, participants);

    expect(participants.get('p1')?.missedVotes).toBe(2);
  });

  it('does not increment a participant who voted this round even if they missed a previous one', () => {
    const participants = new Map([['p1', participant('p1', 'Alice')]]);
    const missedTicket = votingTicket([]);
    recordMissedVotes(missedTicket, participants);
    expect(participants.get('p1')?.missedVotes).toBe(1);

    const votedTicket = votingTicket([['p1', '3']]);
    recordMissedVotes(votedTicket, participants);

    expect(participants.get('p1')?.missedVotes).toBe(1);
  });
});

describe('RoomStore.leaveRoom', () => {
  it('removes the participant entirely from the room', () => {
    const store = new RoomStore();
    const { room } = store.createRoom('Alice', T0);
    const { participantId: bobId } = store.joinRoom(room.id, 'Bob', T0);

    store.leaveRoom(room.id, bobId, T0);

    expect(room.participants.has(bobId)).toBe(false);
    expect(room.participants.size).toBe(1);
  });

  it('stamps emptySince when the leaving participant was the last one connected', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);

    store.leaveRoom(room.id, hostId, T0 + 1000);

    expect(room.emptySince).toBe(T0 + 1000);
  });

  it('does not stamp emptySince if another connected participant remains', () => {
    const store = new RoomStore();
    const { room, participantId: hostId } = store.createRoom('Alice', T0);
    store.joinRoom(room.id, 'Bob', T0);

    store.leaveRoom(room.id, hostId, T0 + 1000);

    expect(room.emptySince).toBeNull();
  });

  it('does nothing for a room that no longer exists', () => {
    const store = new RoomStore();

    expect(() => store.leaveRoom('NOPE00', 'anyone', T0)).not.toThrow();
  });
});
