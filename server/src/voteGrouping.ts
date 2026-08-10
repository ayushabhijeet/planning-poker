import { VOTE_VALUES } from './config.js';
import type { Participant, ParticipantId, RevealPayload, Ticket } from './types.js';

export function buildRevealPayload(
  ticket: Ticket,
  participants: Map<ParticipantId, Participant>,
): RevealPayload {
  const byValue = new Map<string, Array<{ id: ParticipantId; name: string; note: string }>>();

  for (const [participantId, vote] of ticket.votes) {
    const participant = participants.get(participantId);
    if (!participant) continue;

    const entry = { id: participant.id, name: participant.name, note: vote.note };
    const group = byValue.get(vote.value);
    if (group) {
      group.push(entry);
    } else {
      byValue.set(vote.value, [entry]);
    }
  }

  const groups = Array.from(byValue.entries())
    .map(([value, entries]) => ({ value: value as (typeof VOTE_VALUES)[number], count: entries.length, participants: entries }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return VOTE_VALUES.indexOf(a.value) - VOTE_VALUES.indexOf(b.value);
    });

  const nonVoters = Array.from(participants.values())
    .filter((p) => !p.isObserver && !ticket.votes.has(p.id))
    .map((p) => ({ id: p.id, name: p.name }));

  return { groups, nonVoters };
}
