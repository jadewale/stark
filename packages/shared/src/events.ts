// Inngest event contract shared by every part of the app.
// Producers send these names with these payloads; Inngest functions subscribe to them.

export const EVENTS = {
  /** Sent once, right after a user row is created (first sign-in, Google or email). */
  userSignedUp: 'user/signed-up',
  /** A player asked to join a team. Processed one at a time per game by an Inngest function. */
  gameJoinRequested: 'game/join-requested',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export type EventPayloads = {
  [EVENTS.userSignedUp]: { userId: string; email: string; name: string };
  [EVENTS.gameJoinRequested]: { requestId: string; userId: string; gameId: string; teamId: string };
};

