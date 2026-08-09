import { useState } from 'react';
import { TIMER_OPTIONS } from '../lib/config';
import type { RoomSession } from '../lib/socket';

export default function IdleView({ session, isHost }: { session: RoomSession; isHost: boolean }) {
  const [title, setTitle] = useState('');
  const [timerSeconds, setTimerSeconds] = useState<number | null>(null);

  if (!isHost) {
    return (
      <div className="panel panel-center empty-state">
        <svg className="empty-state-icon" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p>Waiting for the host to start grooming the next ticket…</p>
      </div>
    );
  }

  function handleStart(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    session.startRound(trimmed, timerSeconds);
  }

  return (
    <div className="panel">
      <h2>Start grooming</h2>
      <form onSubmit={handleStart} className="form">
        <label>
          Ticket title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. PROJ-123 Add password reset"
            maxLength={200}
            autoFocus
            required
          />
        </label>
        <div className="field-group">
          <span className="field-label">Timer (optional)</span>
          <div className="segmented">
            {TIMER_OPTIONS.map((secs) => (
              <button
                key={secs ?? 'none'}
                type="button"
                className={secs === timerSeconds ? 'segmented-option active' : 'segmented-option'}
                onClick={() => setTimerSeconds(secs)}
              >
                {secs ? `${secs}s` : 'No timer'}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="btn btn-primary btn-block">
          Start grooming
        </button>
      </form>
    </div>
  );
}
