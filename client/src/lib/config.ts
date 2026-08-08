export const VOTE_VALUES = ['1', '2', '3', '5', '8', '13', '?'] as const;
export type VoteValue = (typeof VOTE_VALUES)[number];

// Stable per-value colors (index-aligned with VOTE_VALUES) so a given number
// always reads the same color across rounds and sessions — '?' gets neutral gray.
const VOTE_VALUE_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#94a3b8'];

export function voteValueColor(value: string): string {
  const index = VOTE_VALUES.indexOf(value as VoteValue);
  return VOTE_VALUE_COLORS[index] ?? VOTE_VALUE_COLORS[VOTE_VALUE_COLORS.length - 1];
}

export const TIMER_OPTIONS = [null, 10, 20, 30, 40, 60] as const;

export const MAX_NOTE_LENGTH = 500;
