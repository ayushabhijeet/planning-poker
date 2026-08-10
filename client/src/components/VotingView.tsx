import { useEffect, useRef, useState } from 'react';
import { avatarColorIndex, initials } from '../lib/avatarColor';
import { MAX_NOTE_LENGTH, VOTE_VALUES, type VoteValue } from '../lib/config';
import type { RoomSession } from '../lib/socket';
import type { ParticipantView, TicketView, Vote } from '../lib/types';
import VotingTable from './VotingTable';

function useCountdown(timerEndsAt: number | null): number | null {
  const [remaining, setRemaining] = useState<number | null>(
    timerEndsAt ? Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)) : null,
  );

  useEffect(() => {
    if (!timerEndsAt) {
      setRemaining(null);
      return;
    }
    const tick = () => setRemaining(Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [timerEndsAt]);

  return remaining;
}

function CountdownRing({ remaining, total }: { remaining: number; total: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const fraction = total > 0 ? Math.max(0, remaining / total) : 0;
  const urgency = fraction <= 0.15 ? 'urgent' : fraction <= 0.4 ? 'warning' : 'normal';

  return (
    <div className={`countdown-ring countdown-${urgency}`}>
      <svg width="60" height="60" viewBox="0 0 60 60">
        <circle className="countdown-track" cx="30" cy="30" r={radius} />
        <circle
          className="countdown-progress"
          cx="30"
          cy="30"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
        />
      </svg>
      <span className="countdown-number">{remaining}</span>
    </div>
  );
}

function VotedAvatarStack({ participants, votedIds }: { participants: ParticipantView[]; votedIds: string[] }) {
  const voted = participants.filter((p) => votedIds.includes(p.id));
  return (
    <div className="voted-stack-row">
      <div className="avatar-stack">
        {voted.slice(0, 6).map((p) => (
          <span key={p.id} className={`avatar avatar-sm avatar-c${avatarColorIndex(p.id)}`} title={p.name}>
            {initials(p.name)}
          </span>
        ))}
        {voted.length > 6 && <span className="avatar avatar-sm avatar-overflow">+{voted.length - 6}</span>}
      </div>
      <span className="vote-progress">
        {votedIds.length}/{participants.length} voted
      </span>
    </div>
  );
}

export default function VotingView({
  session,
  isHost,
  isObserver,
  ticket,
  initialVote,
  participants,
}: {
  session: RoomSession;
  isHost: boolean;
  isObserver: boolean;
  ticket: TicketView;
  initialVote: Vote | null;
  participants: ParticipantView[];
}) {
  const [selected, setSelected] = useState<VoteValue | null>(initialVote?.value ?? null);
  const [note, setNote] = useState(initialVote?.note ?? '');
  const [submitted, setSubmitted] = useState(Boolean(initialVote));

  const remaining = useCountdown(ticket.timerEndsAt);
  const voters = participants.filter((p) => !p.isObserver);

  function handleSubmit() {
    if (!selected) return;
    session.submitVote(selected, note.trim());
    setSubmitted(true);
  }

  function handleReveal() {
    // If the host picked a bubble but never clicked Submit, submit it now —
    // same socket, so this is guaranteed to be processed before reveal-round.
    if (selected) {
      session.submitVote(selected, note.trim());
    }
    session.revealRound();
  }

  // Auto-submit whatever is currently selected the instant the countdown hits
  // zero, so picking a bubble but forgetting to click Submit still counts.
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const noteRef = useRef(note);
  noteRef.current = note;
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    if (remaining !== 0 || autoSubmittedRef.current || isObserver) return;
    autoSubmittedRef.current = true;
    if (selectedRef.current) {
      session.submitVote(selectedRef.current, noteRef.current.trim());
      setSubmitted(true);
    }
  }, [remaining, session, isObserver]);

  return (
    <div className="voting-layout">
      <div className="panel">
        <div className="ticket-header">
          <h2>{ticket.title}</h2>
          {remaining !== null && ticket.timerSeconds && <CountdownRing remaining={remaining} total={ticket.timerSeconds} />}
        </div>

        <VotedAvatarStack participants={voters} votedIds={ticket.votedParticipantIds} />

        {isObserver ? (
          <div className="observer-notice">You're observing this round — sit back and watch the votes come in.</div>
        ) : (
          <>
            <div className="bubble-row">
              {VOTE_VALUES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={value === selected ? 'bubble bubble-selected' : 'bubble'}
                  onClick={() => {
                    setSelected(value);
                    setSubmitted(false);
                  }}
                >
                  {value}
                </button>
              ))}
            </div>

            <label className="note-label">
              Notes (optional)
              <textarea
                value={note}
                onChange={(e) => {
                  setNote(e.target.value.slice(0, MAX_NOTE_LENGTH));
                  setSubmitted(false);
                }}
                placeholder="Assumptions, edge cases, questions…"
                rows={3}
                maxLength={MAX_NOTE_LENGTH}
              />
              <span className="char-counter">
                {note.length}/{MAX_NOTE_LENGTH}
              </span>
            </label>

            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={!selected}>
                {submitted ? '✓ Vote submitted' : 'Submit vote'}
              </button>
              {submitted && <span className="submitted-hint">You can change your vote until reveal.</span>}
            </div>
          </>
        )}

        {isHost && (
          <div className="host-controls">
            <button type="button" className="btn btn-secondary" onClick={handleReveal}>
              Reveal now
            </button>
          </div>
        )}
      </div>

      <VotingTable participants={voters} votedIds={ticket.votedParticipantIds} />
    </div>
  );
}
