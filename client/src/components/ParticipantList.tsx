import { avatarColorIndex, initials } from '../lib/avatarColor';
import type { ParticipantId, ParticipantView } from '../lib/types';

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function ParticipantList({
  participants,
  votedIds,
  youId,
}: {
  participants: ParticipantView[];
  votedIds?: ParticipantId[];
  youId: ParticipantId;
}) {
  const votedSet = new Set(votedIds ?? []);

  return (
    <ul className="participant-list">
      {participants.map((p) => {
        const isYou = p.id === youId;
        return (
          <li
            key={p.id}
            className={[
              'participant',
              p.connected ? '' : 'participant-offline',
              isYou ? 'participant-you' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className={`avatar avatar-c${avatarColorIndex(p.id)} ${p.connected ? 'avatar-online' : ''}`} title={p.name}>
              {initials(p.name)}
              {votedIds && votedSet.has(p.id) && (
                <span className="vote-check-badge">
                  <CheckIcon />
                </span>
              )}
            </span>
            <span className="participant-name">
              <span className="participant-name-text">{p.name}</span>
              {isYou && <span className="badge badge-you">You</span>}
              {p.isHost && <span className="badge badge-host">Host</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
