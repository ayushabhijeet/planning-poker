export const VOTE_VALUES = ['1', '2', '3', '5', '8', '13', '?'] as const;

export const TIMER_OPTIONS = [null, 10, 20, 30, 40, 60] as const;

export const ROOM_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export const ROOM_ID_LENGTH = 6;

export const MAX_NOTE_LENGTH = 500;

export const ROOM_EMPTY_TTL_MS = 30 * 60 * 1000;
export const CLEANUP_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

// Server reveals slightly after the advertised timerEndsAt so that clients'
// auto-submit-on-expiry (fired from their own countdown hitting 0) has time
// to reach the server before the round is locked in as revealed.
export const AUTO_REVEAL_GRACE_MS = 800;
