import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { VoteValue } from './config';
import type { AckResponse, ParticipantView, RevealPayload, RoomStateSnapshot, Vote } from './types';

const STORAGE_KEY = 'grooming-session';
const TOAST_DURATION_MS = 5000;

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

export interface Toast {
  id: number;
  message: string;
  type: 'error' | 'info';
}

interface RoundStartedPayload {
  title: string;
  timerSeconds: number | null;
  timerEndsAt: number | null;
}

export type RoomSession = ReturnType<typeof useRoomSession>;

export function useRoomSession() {
  const socketRef = useRef<Socket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [connectionLost, setConnectionLost] = useState(false);
  const [roomState, setRoomState] = useState<RoomStateSnapshot | null>(null);
  const [myVote, setMyVote] = useState<Vote | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [roundKey, setRoundKey] = useState(0);
  const toastIdRef = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, type: Toast['type']) => {
      const id = ++toastIdRef.current;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => dismissToast(id), TOAST_DURATION_MS);
    },
    [dismissToast],
  );

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;

    // Fires on the initial connection AND every time Socket.IO's built-in
    // reconnection succeeds after a dropped connection. Re-attempting the
    // stored rejoin here (rather than only once on mount) is what actually
    // restores room membership after a network blip — without it, the
    // client looks "connected" again but the server has no idea which room
    // or participant this new connection belongs to.
    socket.on('connect', () => {
      setConnectionLost(false);
      const stored = loadStoredSession();
      if (!stored) {
        setStatus('landing');
        return;
      }
      socket.emit('rejoin-room', stored, (res: AckResponse<{ roomState: RoomStateSnapshot }>) => {
        if (res.ok) {
          setRoomState(res.roomState);
          setMyVote(res.roomState.ticket?.myVote ?? null);
          setStatus('in-room');
        } else {
          storeSession(null);
          setStatus('landing');
          pushToast('This room no longer exists.', 'error');
        }
      });
    });

    socket.on('disconnect', () => {
      setConnectionLost(true);
    });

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
      setStatus('landing');
      pushToast('The host closed this room.', 'info');
    });

    socket.on('error', (payload: { code: string; message: string }) => {
      pushToast(payload.message, 'error');
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createRoom = useCallback(
    (hostName: string, asObserver: boolean): Promise<void> => {
      return new Promise((resolve) => {
        socketRef.current?.emit(
          'create-room',
          { hostName, asObserver },
          (res: AckResponse<{ roomId: string; participantId: string; roomState: RoomStateSnapshot }>) => {
            if (res.ok) {
              storeSession({ roomId: res.roomId, participantId: res.participantId });
              setRoomState(res.roomState);
              setMyVote(null);
              setStatus('in-room');
            } else {
              pushToast(res.message, 'error');
            }
            resolve();
          },
        );
      });
    },
    [pushToast],
  );

  const joinRoom = useCallback(
    (roomId: string, name: string, asObserver: boolean): Promise<void> => {
      return new Promise((resolve) => {
        socketRef.current?.emit(
          'join-room',
          { roomId, name, asObserver },
          (res: AckResponse<{ participantId: string; roomState: RoomStateSnapshot }>) => {
            if (res.ok) {
              storeSession({ roomId, participantId: res.participantId });
              setRoomState(res.roomState);
              setMyVote(res.roomState.ticket?.myVote ?? null);
              setStatus('in-room');
            } else {
              pushToast(res.message, 'error');
            }
            resolve();
          },
        );
      });
    },
    [pushToast],
  );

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

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit('leave-room');
    storeSession(null);
    setRoomState(null);
    setMyVote(null);
    setStatus('landing');
  }, []);

  return {
    status,
    connectionLost,
    roomState,
    myVote,
    roundKey,
    toasts,
    dismissToast,
    createRoom,
    joinRoom,
    startRound,
    submitVote,
    revealRound,
    nextTicket,
    closeRoom,
    leaveRoom,
  };
}
