/** Cómo se organiza un chat y cuántos hay en cada estado. */
export type InboxCounts = {
  unread: number;
  pinned: number;
  muted: number;
  archived: number;
  blocked: number;
  labels: Record<string, number>;
};

export const EMPTY_COUNTS: InboxCounts = { unread: 0, pinned: 0, muted: 0, archived: 0, blocked: 0, labels: {} };

export type ChatChanges = {
  unread?: boolean;
  read_up_to?: number;
  pinned?: boolean;
  muted?: boolean;
  blocked?: boolean;
};
