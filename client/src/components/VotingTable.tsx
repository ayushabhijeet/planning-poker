import { avatarColorIndex, initials } from '../lib/avatarColor';
import type { ParticipantId, ParticipantView } from '../lib/types';

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function VotingTable({
  participants,
  votedIds,
}: {
  participants: ParticipantView[];
  votedIds: ParticipantId[];
}) {
  const votedSet = new Set(votedIds);

  return (
    <aside className="voting-table-panel">
      <span className="field-label">At the table</span>
      <div className="poker-table">
        {participants.map((p, i) => {
          const voted = votedSet.has(p.id);
          return (
            <div key={p.id} className="poker-seat">
              <div
                className={voted ? 'poker-card poker-card-voted' : 'poker-card'}
                style={{ animationDelay: `${(i % 6) * 0.4}s` }}
              >
                <div className="poker-card-back" />
                <span className="poker-card-suit" aria-hidden="true">
                  ♠
                </span>
                {voted && (
                  <span className="poker-card-check">
                    <CheckIcon />
                  </span>
                )}
                <span className={`avatar avatar-sm avatar-c${avatarColorIndex(p.id)} poker-card-avatar`}>
                  {initials(p.name)}
                </span>
              </div>
              <span className="poker-seat-name" title={p.name}>
                {p.name}
              </span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
