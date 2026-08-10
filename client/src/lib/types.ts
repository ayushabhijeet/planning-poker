import type { VoteValue } from './config';

export type ParticipantId = string;

export interface ParticipantView {
  id: ParticipantId;
  name: string;
  connected: boolean;
  isHost: boolean;
  missedVotes: number;
  isObserver: boolean;
}

export interface Vote {
  value: VoteValue;
  note: string;
}

export interface RevealGroup {
  value: VoteValue;
  count: number;
  participants: Array<{ id: ParticipantId; name: string; note: string }>;
}

export interface RevealPayload {
  groups: RevealGroup[];
  nonVoters: Array<{ id: ParticipantId; name: string }>;
}

export interface TicketView {
  title: string;
  timerSeconds: number | null;
  timerEndsAt: number | null;
  status: 'voting' | 'revealed';
  votedParticipantIds: ParticipantId[];
  myVote: Vote | null;
  reveal: RevealPayload | null;
}

export interface RoomStateSnapshot {
  roomId: string;
  hostId: ParticipantId;
  you: ParticipantId;
  participants: ParticipantView[];
  ticket: TicketView | null;
}

export type AckResponse<T> = ({ ok: true } & T) | { ok: false; code: string; message: string };
