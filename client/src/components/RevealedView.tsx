import { avatarColorIndex, initials } from '../lib/avatarColor';
import { voteValueColor } from '../lib/config';
import type { RoomSession } from '../lib/socket';
import type { TicketView } from '../lib/types';

interface CardEntry {
  id: string;
  name: string;
  note: string;
  value: string | null;
  color: string;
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
  const reveal = ticket.reveal;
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

  const cards: CardEntry[] = [
    ...reveal.groups.flatMap((group) =>
      group.participants.map((p) => ({ id: p.id, name: p.name, note: p.note, value: group.value, color: voteValueColor(group.value) })),
    ),
    ...reveal.nonVoters.map((p) => ({ id: p.id, name: p.name, note: '', value: null, color: '' })),
  ];

  return (
    <div className={consensus ? 'panel reveal-panel reveal-consensus' : 'panel reveal-panel'}>
      <div className="reveal-heading">
        <div>
          <h2>{ticket.title}</h2>
          <p className="subtitle">Votes revealed</p>
        </div>
        {consensus && (
          <span className="consensus-badge">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Consensus
          </span>
        )}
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
            style={{ animationDelay: `${i * 55}ms`, ...(card.value !== null ? { borderTopColor: card.color } : {}) }}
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
          <button type="button" className="btn btn-primary" onClick={session.nextTicket}>
            Next ticket →
          </button>
        </div>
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
