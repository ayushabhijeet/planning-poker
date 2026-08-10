import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import ParticipantList from '../components/ParticipantList';
import IdleView from '../components/IdleView';
import VotingView from '../components/VotingView';
import RevealedView from '../components/RevealedView';
import type { RoomSession } from '../lib/socket';

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function RoomPage({ session }: { session: RoomSession }) {
  const [copied, setCopied] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const roomState = session.roomState!;
  const isHost = roomState.you === roomState.hostId;
  const onlineCount = roomState.participants.filter((p) => p.connected).length;
  const isObserver = roomState.participants.find((p) => p.id === roomState.you)?.isObserver ?? false;

  function handleCopy() {
    navigator.clipboard?.writeText(roomState.roomId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="room-page">
      <header className="room-header">
        <div className="room-id-block">
          <span className="room-id-label">Room</span>
          <button type="button" className="room-id" onClick={handleCopy} title="Click to copy">
            <span>{roomState.roomId}</span>
            {copied ? <CheckIcon /> : <CopyIcon />}
          </button>
          <span className="online-chip">{onlineCount} online</span>
        </div>
        {isHost ? (
          <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmingClose(true)}>
            Close room
          </button>
        ) : (
          <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmingLeave(true)}>
            Leave room
          </button>
        )}
      </header>

      <div className="room-body">
        <aside className="room-sidebar">
          <h3>Participants</h3>
          <ParticipantList
            participants={roomState.participants}
            votedIds={roomState.ticket?.status === 'voting' ? roomState.ticket.votedParticipantIds : undefined}
            youId={roomState.you}
          />
        </aside>

        <main className="room-main">
          {!roomState.ticket && <IdleView session={session} isHost={isHost} />}
          {roomState.ticket?.status === 'voting' && (
            <VotingView
              key={session.roundKey}
              session={session}
              isHost={isHost}
              isObserver={isObserver}
              ticket={roomState.ticket}
              initialVote={session.myVote}
              participants={roomState.participants}
            />
          )}
          {roomState.ticket?.status === 'revealed' && (
            <RevealedView session={session} isHost={isHost} ticket={roomState.ticket} />
          )}
        </main>
      </div>

      {confirmingClose && (
        <ConfirmDialog
          title="Close this room?"
          message="Everyone will be disconnected and this cannot be undone."
          confirmLabel="Close room"
          onConfirm={() => {
            session.closeRoom();
            setConfirmingClose(false);
          }}
          onCancel={() => setConfirmingClose(false)}
        />
      )}

      {confirmingLeave && (
        <ConfirmDialog
          title="Leave this room?"
          message="You can rejoin later with the same room ID and name."
          confirmLabel="Leave room"
          onConfirm={() => {
            session.leaveRoom();
            setConfirmingLeave(false);
          }}
          onCancel={() => setConfirmingLeave(false)}
        />
      )}
    </div>
  );
}
