import { useState } from 'react';
import type { RoomSession } from '../lib/socket';

export default function LandingPage({ session }: { session: RoomSession }) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [asObserver, setAsObserver] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    if (mode === 'create') {
      await session.createRoom(name.trim(), asObserver);
    } else {
      await session.joinRoom(roomId.trim().toUpperCase(), name.trim(), asObserver);
    }
    setSubmitting(false);
  }

  return (
    <div className="page-center">
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />
      <div className="card card-landing">
        <div className="brand-mark">
          <span className="brand-cards" aria-hidden="true">
            🂡
          </span>
        </div>
        <h1 className="gradient-text">Sprint Grooming</h1>
        <p className="subtitle">Vote on story points together, in real time.</p>

        <div className="tabs">
          <div className={`tab-thumb ${mode === 'join' ? 'tab-thumb-right' : ''}`} />
          <button className={mode === 'create' ? 'tab active' : 'tab'} onClick={() => setMode('create')} type="button">
            Create room
          </button>
          <button className={mode === 'join' ? 'tab active' : 'tab'} onClick={() => setMode('join')} type="button">
            Join room
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form">
          {mode === 'join' && (
            <label>
              Room ID
              <input
                className="input-mono"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="K3F9QZ"
                maxLength={12}
                autoFocus
                required
              />
            </label>
          )}
          <label>
            Your name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Priya"
              maxLength={40}
              autoFocus={mode === 'create'}
              required
            />
          </label>
          <label className="checkbox-label">
            <input type="checkbox" checked={asObserver} onChange={(e) => setAsObserver(e.target.checked)} />
            Join as observer (won't vote)
          </label>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {mode === 'create' ? 'Create room' : 'Join room'}
          </button>
        </form>
      </div>
    </div>
  );
}
