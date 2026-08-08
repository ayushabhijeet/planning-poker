import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { VoteValue } from './config';
import type { AckResponse, ParticipantView, RevealPayload, RoomStateSnapshot, Vote } from './types';

const STORAGE_KEY = 'grooming-session';

interface StoredSession {
  roomId: string;
  participantId: string;
}

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function storeSession(session: StoredSession | null): void {
  if (session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export type ConnectionStatus = 'connecting' | 'landing' | 'in-room';

interface RoundStartedPayload {
  title: string;
  timerSeconds: number | null;
  timerEndsAt: number | null;
}

export type RoomSession = ReturnType<typeof useRoomSession>;

export function useRoomSession() {
  const socketRef = useRef<Socket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [roomState, setRoomState] = useState<RoomStateSnapshot | null>(null);
  const [myVote, setMyVote] = useState<Vote | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState(0);

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;

    socket.on('participants-updated', (participants: ParticipantView[]) => {
      setRoomState((prev) => (prev ? { ...prev, participants } : prev));
    });

    socket.on('round-started', (payload: RoundStartedPayload) => {
      setMyVote(null);
      setRoundKey((k) => k + 1);
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              ticket: {
                title: payload.title,
                timerSeconds: payload.timerSeconds,
                timerEndsAt: payload.timerEndsAt,
                status: 'voting',
                votedParticipantIds: [],
                myVote: null,
                reveal: null,
              },
            }
          : prev,
      );
    });

    socket.on('vote-count-updated', (payload: { votedParticipantIds: string[] }) => {
      setRoomState((prev) =>
        prev && prev.ticket
          ? { ...prev, ticket: { ...prev.ticket, votedParticipantIds: payload.votedParticipantIds } }
          : prev,
      );
    });

    socket.on('round-revealed', (payload: RevealPayload) => {
      setRoomState((prev) =>
        prev && prev.ticket ? { ...prev, ticket: { ...prev.ticket, status: 'revealed', reveal: payload } } : prev,
      );
    });

    socket.on('round-cleared', () => {
      setMyVote(null);
      setRoomState((prev) => (prev ? { ...prev, ticket: null } : prev));
    });

    socket.on('room-closed', () => {
      storeSession(null);
      setRoomState(null);
      setMyVote(null);
      setClosedMessage('The host closed this room.');
      setStatus('landing');
    });

    socket.on('error', (payload: { code: string; message: string }) => {
      setErrorMessage(payload.message);
    });

    const stored = loadStoredSession();
    if (stored) {
      socket.emit(
        'rejoin-room',
        stored,
        (res: AckResponse<{ roomState: RoomStateSnapshot }>) => {
          if (res.ok) {
            setRoomState(res.roomState);
            setMyVote(res.roomState.ticket?.myVote ?? null);
            setStatus('in-room');
          } else {
            storeSession(null);
            setStatus('landing');
          }
        },
      );
    } else {
      setStatus('landing');
    }

    return () => {
      socket.disconnect();
    };
  }, []);

  const createRoom = useCallback((hostName: string): Promise<void> => {
    return new Promise((resolve) => {
      socketRef.current?.emit(
        'create-room',
        { hostName },
        (res: AckResponse<{ roomId: string; participantId: string; roomState: RoomStateSnapshot }>) => {
          if (res.ok) {
            storeSession({ roomId: res.roomId, participantId: res.participantId });
            setRoomState(res.roomState);
            setMyVote(null);
            setErrorMessage(null);
            setStatus('in-room');
          } else {
            setErrorMessage(res.message);
          }
          resolve();
        },
      );
    });
  }, []);

  const joinRoom = useCallback((roomId: string, name: string): Promise<void> => {
    return new Promise((resolve) => {
      socketRef.current?.emit(
        'join-room',
        { roomId, name },
        (res: AckResponse<{ participantId: string; roomState: RoomStateSnapshot }>) => {
          if (res.ok) {
            storeSession({ roomId, participantId: res.participantId });
            setRoomState(res.roomState);
            setMyVote(res.roomState.ticket?.myVote ?? null);
            setErrorMessage(null);
            setStatus('in-room');
          } else {
            setErrorMessage(res.message);
          }
          resolve();
        },
      );
    });
  }, []);

  const startRound = useCallback((title: string, timerSeconds: number | null) => {
    socketRef.current?.emit('start-round', { title, timerSeconds });
  }, []);

  const submitVote = useCallback((value: VoteValue, note: string) => {
    setMyVote({ value, note });
    socketRef.current?.emit('submit-vote', { value, note });
  }, []);

  const revealRound = useCallback(() => {
    socketRef.current?.emit('reveal-round');
  }, []);

  const nextTicket = useCallback(() => {
    socketRef.current?.emit('next-ticket');
  }, []);

  const closeRoom = useCallback(() => {
    socketRef.current?.emit('close-room');
  }, []);

  return {
    status,
    roomState,
    myVote,
    roundKey,
    errorMessage,
    closedMessage,
    createRoom,
    joinRoom,
    startRound,
    submitVote,
    revealRound,
    nextTicket,
    closeRoom,
    clearError: () => setErrorMessage(null),
  };
}
