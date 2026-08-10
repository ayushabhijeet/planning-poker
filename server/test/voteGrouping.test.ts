import { describe, expect, it } from 'vitest';
import { buildRevealPayload } from '../src/voteGrouping.js';
import type { Participant, Ticket } from '../src/types.js';

function participant(id: string, name: string, isObserver = false): Participant {
  return { id, name, socketId: null, connected: true, missedVotes: 0, isObserver };
}

function ticketWithVotes(votes: Array<[string, string, string]>): Ticket {
  return {
    title: 'Sample ticket',
    timerSeconds: null,
    timerEndsAt: null,
    status: 'revealed',
    votes: new Map(votes.map(([id, value, note]) => [id, { value: value as never, note }])),
  };
}

describe('buildRevealPayload', () => {
  it('groups votes by value with correct counts', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Bob')],
      ['p3', participant('p3', 'Carol')],
    ]);
    const ticket = ticketWithVotes([
      ['p1', '3', ''],
      ['p2', '3', ''],
      ['p3', '5', ''],
    ]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.groups).toHaveLength(2);
    const threeGroup = payload.groups.find((g) => g.value === '3');
    expect(threeGroup?.count).toBe(2);
    expect(threeGroup?.participants.map((p) => p.name).sort()).toEqual(['Alice', 'Bob']);
  });

  it('sorts groups by count descending', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Bob')],
      ['p3', participant('p3', 'Carol')],
      ['p4', participant('p4', 'Dave')],
      ['p5', participant('p5', 'Eve')],
    ]);
    const ticket = ticketWithVotes([
      ['p1', '2', ''],
      ['p2', '2', ''],
      ['p3', '3', ''],
      ['p4', '3', ''],
      ['p5', '3', ''],
    ]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.groups.map((g) => g.value)).toEqual(['3', '2']);
  });

  it('breaks count ties by ascending vote-value order', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Bob')],
    ]);
    const ticket = ticketWithVotes([
      ['p1', '13', ''],
      ['p2', '2', ''],
    ]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.groups.map((g) => g.value)).toEqual(['2', '13']);
  });

  it('attaches each participant note to their entry in the group', () => {
    const participants = new Map([['p1', participant('p1', 'Alice')]]);
    const ticket = ticketWithVotes([['p1', '5', 'edge case: null input']]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.groups[0].participants[0]).toEqual({
      id: 'p1',
      name: 'Alice',
      note: 'edge case: null input',
    });
  });

  it('lists participants who did not vote separately from groups', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Bob')],
    ]);
    const ticket = ticketWithVotes([['p1', '5', '']]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.nonVoters).toEqual([{ id: 'p2', name: 'Bob' }]);
  });

  it('excludes observers from nonVoters even if they did not vote', () => {
    const participants = new Map([
      ['p1', participant('p1', 'Alice')],
      ['p2', participant('p2', 'Carol', true)],
    ]);
    const ticket = ticketWithVotes([['p1', '5', '']]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.nonVoters).toEqual([]);
  });

  it('returns empty groups and all participants as non-voters when nobody voted', () => {
    const participants = new Map([['p1', participant('p1', 'Alice')]]);
    const ticket = ticketWithVotes([]);

    const payload = buildRevealPayload(ticket, participants);

    expect(payload.groups).toEqual([]);
    expect(payload.nonVoters).toEqual([{ id: 'p1', name: 'Alice' }]);
  });
});
