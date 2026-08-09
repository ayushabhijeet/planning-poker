import { useMemo, useState } from 'react';
import { avatarColorIndex, initials } from '../lib/avatarColor';
import { voteValueColor } from '../lib/config';
import type { RoomSession } from '../lib/socket';
import type { TicketView } from '../lib/types';
import ConfirmDialog from './ConfirmDialog';

interface CardEntry {
  id: string;
  name: string;
  note: string;
  value: string | null;
  color: string;
}

function shuffledDelays(count: number, stepMs: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const delays = new Array(count);
  order.forEach((originalIndex, shuffledPosition) => {
    delays[originalIndex] = shuffledPosition * stepMs;
  });
  return delays;
}

export default function RevealedView({
  session,
  isHost,
  ticket,
}: {
  session: RoomSession;
  isHost: boolean;
  ticket: TicketView;
}) {
  const [confirmingNext, setConfirmingNext] = useState(false);
  const reveal = ticket.reveal;

  // A fresh shuffle per reveal (not per render) so the flip order is
  // different and unpredictable every time, but stable while this reveal is showing.
  const cardDelays = useMemo(() => shuffledDelays(reveal?.groups.reduce((s, g) => s + g.participants.length, 0) ?? 0, 90), [reveal]);

  if (!reveal) return null;

  const totalVotes = reveal.groups.reduce((sum, g) => sum + g.count, 0);
  const numericVotes = reveal.groups
    .filter((g) => g.value !== '?')
    .flatMap((g) => Array(g.count).fill(Number(g.value)));
  const average = numericVotes.length
    ? (numericVotes.reduce((a, b) => a + b, 0) / numericVotes.length).toFixed(1)
    : null;
  const mostCommon = reveal.groups[0] ?? null;
  const consensus = reveal.groups.length === 1 && (reveal.groups[0]?.count ?? 0) >= 2 && reveal.nonVoters.length === 0;

  const votedCards: CardEntry[] = reveal.groups.flatMap((group) =>
    group.participants.map((p) => ({ id: p.id, name: p.name, note: p.note, value: group.value, color: voteValueColor(group.value) })),
  );
  const cards: CardEntry[] = [
    ...votedCards,
    ...reveal.nonVoters.map((p) => ({ id: p.id, name: p.name, note: '', value: null, color: '' })),
  ];

  return (
    <div className={consensus ? 'panel reveal-panel reveal-consensus' : 'panel reveal-panel'}>
      <div className="reveal-heading">
        <div>
          <h2>{ticket.title}</h2>
          <p className="subtitle">Votes revealed</p>
        </div>
        {consensus && <span className="consensus-badge">🎯 Consensus</span>}
      </div>

      {totalVotes > 0 && (
        <div className="stat-row">
          {average && <StatChip label="Average" value={average} />}
          {mostCommon && <StatChip label="Most picked" value={mostCommon.value} accent={voteValueColor(mostCommon.value)} />}
          <StatChip label="Votes in" value={`${totalVotes}/${totalVotes + reveal.nonVoters.length}`} />
        </div>
      )}

      {reveal.groups.length > 0 && (
        <div className="distribution">
          <div className="distribution-bar">
            {reveal.groups.map((g) => (
              <div
                key={g.value}
                className="distribution-segment"
                style={{ width: `${(g.count / totalVotes) * 100}%`, background: voteValueColor(g.value) }}
                title={`${g.value}: ${g.count} vote${g.count === 1 ? '' : 's'}`}
              />
            ))}
          </div>
          <div className="distribution-legend">
            {reveal.groups.map((g) => (
              <span className="legend-item" key={g.value}>
                <span className="legend-dot" style={{ background: voteValueColor(g.value) }} />
                {g.value} · {g.count}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="vote-card-grid">
        {cards.map((card, i) => (
          <div
            key={card.id}
            className={card.value === null ? 'vote-card vote-card-empty' : 'vote-card'}
            style={{
              animationDelay: `${card.value !== null ? cardDelays[i] ?? 0 : Math.max(...cardDelays, 0) + 90}ms`,
              ...(card.value !== null ? { borderTopColor: card.color } : {}),
            }}
          >
            <div className="vote-card-value" style={card.value !== null ? { color: card.color } : undefined}>
              {card.value ?? '—'}
            </div>
            <div className="vote-card-person">
              <span className={`avatar avatar-sm avatar-c${avatarColorIndex(card.id)}`}>{initials(card.name)}</span>
              <span className="participant-name">{card.name}</span>
            </div>
            {card.note && <p className="reveal-note">{card.note}</p>}
          </div>
        ))}
      </div>

      {isHost && (
        <div className="host-controls">
          <button type="button" className="btn btn-primary" onClick={() => setConfirmingNext(true)}>
            Next ticket →
          </button>
        </div>
      )}

      {confirmingNext && (
        <ConfirmDialog
          title="Move to the next ticket?"
          message="This ticket's votes and notes won't be saved — there's no history to come back to."
          confirmLabel="Next ticket"
          onConfirm={() => {
            session.nextTicket();
            setConfirmingNext(false);
          }}
          onCancel={() => setConfirmingNext(false)}
        />
      )}
    </div>
  );
}

function StatChip({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="stat-chip">
      <span className="stat-chip-label">{label}</span>
      <span className="stat-chip-value" style={accent ? { color: accent } : undefined}>
        {value}
      </span>
    </div>
  );
}
