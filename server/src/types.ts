import type { VOTE_VALUES } from './config.js';

export type ParticipantId = string;
export type VoteValue = (typeof VOTE_VALUES)[number];

export interface Participant {
  id: ParticipantId;
  name: string;
  socketId: string | null;
  connected: boolean;
  missedVotes: number;
  isObserver: boolean;
}

export interface Vote {
  value: VoteValue;
  note: string;
}

export interface Ticket {
  title: string;
  timerSeconds: number | null;
  timerEndsAt: number | null;
  status: 'voting' | 'revealed';
  votes: Map<ParticipantId, Vote>;
}

export interface Room {
  id: string;
  hostId: ParticipantId;
  participants: Map<ParticipantId, Participant>;
  currentTicket: Ticket | null;
  createdAt: number;
  emptySince: number | null;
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

export interface ParticipantView {
  id: ParticipantId;
  name: string;
  connected: boolean;
  isHost: boolean;
  missedVotes: number;
  isObserver: boolean;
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

export interface CreateRoomPayload {
  hostName: string;
  asObserver?: boolean;
}

export interface JoinRoomPayload {
  roomId: string;
  name: string;
  asObserver?: boolean;
}

export interface RejoinRoomPayload {
  roomId: string;
  participantId: ParticipantId;
}

export interface StartRoundPayload {
  title: string;
  timerSeconds: number | null;
}

export interface SubmitVotePayload {
  value: string;
  note: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
}
