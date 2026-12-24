// Inngest event contract shared by every part of the app.
// Producers send these names with these payloads; Inngest functions subscribe to them.

export const EVENTS = {
  /** Sent once, right after a user row is created (first sign-in, Google or email). */
  userSignedUp: 'user/signed-up',
  /** A player asked to join a team. Processed one at a time per game by an Inngest function. */
  gameJoinRequested: 'game/join-requested',
  /** Asks for a new-games digest run now. The 3-hourly schedule runs the same function without this event. */
  digestRequested: 'games/digest-requested',
  /** The admin posted or changed a game's result. */
  gameResultPosted: 'game/result-posted',
  /** Pick the Team of the Week for one week. Sent by POST /api/admin/team-of-the-week. */
  teamOfWeekRequested: 'team-of-week/requested',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

/** What started a digest run: the 3-hourly schedule or an admin. */
export const DIGEST_TRIGGERS = ['admin', 'cron'] as const;
export type DigestTrigger = (typeof DIGEST_TRIGGERS)[number];

export type EventPayloads = {
  [EVENTS.userSignedUp]: { userId: string; email: string; name: string };
  [EVENTS.gameJoinRequested]: { requestId: string; userId: string; gameId: string; teamId: string };
  [EVENTS.digestRequested]: { requestedBy: DigestTrigger };
  /** postedAt is ISO 8601. */
  [EVENTS.gameResultPosted]: { gameId: string; postedAt: string };
  /** weekStart is a Monday, YYYY-MM-DD (UTC). */
  [EVENTS.teamOfWeekRequested]: { weekStart: string };
};

