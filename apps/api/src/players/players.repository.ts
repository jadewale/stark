import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import type { AttributeKey, StarRating } from '@stark/shared';
import { db, schema } from '../db';

const { playerRatings, user } = schema;

export const PLAYERS_REPOSITORY = Symbol('PlayersRepository');

export type Player = { id: string; name: string; image: string | null };
/** A player with their account details, for admins and for the player themselves. */
export type PlayerAccount = Player & { email: string; createdAt: Date };
/** Average and count of one attribute's ratings, with the viewer's own rating of it. */
export type AttributeStats = {
  attributeKey: string;
  average: number;
  count: number;
  mine: { id: string; stars: StarRating; note: string | null } | null;
};
export type SubjectAttributeAverage = { subjectId: string; attributeKey: string; average: number; count: number };
export type RatingRow = {
  id: string;
  raterId: string;
  raterName: string;
  raterImage: string | null;
  stars: StarRating;
  note: string | null;
  updatedAt: Date;
};
export type RatingInput = { raterId: string; subjectId: string; attributeKey: AttributeKey; stars: StarRating; note: string | null };

/** Player profiles and their ratings. Stars outside 1–5 fail on player_ratings_stars_range. */
export interface PlayersRepository {
  findPlayer(id: string): Promise<Player | undefined>;
  findAccount(id: string): Promise<PlayerAccount | undefined>;
  /** Every player's account, oldest first. */
  listAccounts(): Promise<PlayerAccount[]>;
  /** One row per attribute someone has rated on `subjectId`. Attributes nobody rated are absent. */
  attributeStats(subjectId: string, viewerId: string): Promise<AttributeStats[]>;
  /** Attribute averages per subject, for many players at once. Subjects with no ratings are absent. */
  attributeAverages(subjectIds: string[]): Promise<SubjectAttributeAverage[]>;
  /** Every rating of one attribute on `subjectId`, most recently updated first. */
  listRatings(subjectId: string, attributeKey: AttributeKey): Promise<RatingRow[]>;
  /** Creates or replaces the rater's rating of this attribute. */
  upsertRating(input: RatingInput): Promise<void>;
  /** Returns false if the rater had no rating of this attribute. */
  deleteRating(raterId: string, subjectId: string, attributeKey: AttributeKey): Promise<boolean>;
  /** Clears the note on a rating of `subjectId`, keeping the stars. Returns false if no such rating is on their profile. */
  clearNote(subjectId: string, ratingId: string): Promise<boolean>;
  /** The subject a rating belongs to, or undefined if the rating doesn't exist. */
  findRatingSubject(ratingId: string): Promise<string | undefined>;
  setImage(userId: string, url: string): Promise<void>;
}

const accountColumns = { id: user.id, name: user.name, image: user.image, email: user.email, createdAt: user.createdAt };

@Injectable()
export class DrizzlePlayersRepository implements PlayersRepository {
  async findPlayer(id: string) {
    const [row] = await db.select({ id: user.id, name: user.name, image: user.image }).from(user).where(eq(user.id, id));
    return row;
  }

  async findAccount(id: string) {
    const [row] = await db.select(accountColumns).from(user).where(eq(user.id, id));
    return row;
  }

  listAccounts() {
    return db.select(accountColumns).from(user).orderBy(asc(user.createdAt), asc(user.id));
  }

  async attributeStats(subjectId: string, viewerId: string) {
    const ofSubject = eq(playerRatings.subjectId, subjectId);
    const [stats, mine] = await Promise.all([
      db
        .select({
          attributeKey: playerRatings.attributeKey,
          average: sql<number>`avg(${playerRatings.stars})::float8`,
          count: count(),
        })
        .from(playerRatings)
        .where(ofSubject)
        .groupBy(playerRatings.attributeKey),
      db
        .select({ attributeKey: playerRatings.attributeKey, id: playerRatings.id, stars: playerRatings.stars, note: playerRatings.note })
        .from(playerRatings)
        .where(and(ofSubject, eq(playerRatings.raterId, viewerId))),
    ]);
    const mineByKey = new Map(mine.map(({ attributeKey, ...r }) => [attributeKey, { ...r, stars: r.stars as StarRating }]));
    return stats.map((s) => ({ ...s, mine: mineByKey.get(s.attributeKey) ?? null }));
  }

  async attributeAverages(subjectIds: string[]) {
    if (!subjectIds.length) return [];
    return db
      .select({
        subjectId: playerRatings.subjectId,
        attributeKey: playerRatings.attributeKey,
        average: sql<number>`avg(${playerRatings.stars})::float8`,
        count: count(),
      })
      .from(playerRatings)
      .where(inArray(playerRatings.subjectId, subjectIds))
      .groupBy(playerRatings.subjectId, playerRatings.attributeKey);
  }

  async listRatings(subjectId: string, attributeKey: AttributeKey) {
    const rows = await db
      .select({
        id: playerRatings.id,
        raterId: playerRatings.raterId,
        raterName: user.name,
        raterImage: user.image,
        stars: playerRatings.stars,
        note: playerRatings.note,
        updatedAt: playerRatings.updatedAt,
      })
      .from(playerRatings)
      .innerJoin(user, eq(user.id, playerRatings.raterId))
      .where(and(eq(playerRatings.subjectId, subjectId), eq(playerRatings.attributeKey, attributeKey)))
      .orderBy(desc(playerRatings.updatedAt), desc(playerRatings.id));
    return rows as RatingRow[];
  }

  async upsertRating(input: RatingInput) {
    await db
      .insert(playerRatings)
      .values(input)
      .onConflictDoUpdate({
        target: [playerRatings.raterId, playerRatings.subjectId, playerRatings.attributeKey],
        set: { stars: input.stars, note: input.note, updatedAt: sql`now()` },
      });
  }

  async deleteRating(raterId: string, subjectId: string, attributeKey: AttributeKey) {
    const deleted = await db
      .delete(playerRatings)
      .where(
        and(
          eq(playerRatings.raterId, raterId),
          eq(playerRatings.subjectId, subjectId),
          eq(playerRatings.attributeKey, attributeKey),
        ),
      )
      .returning({ id: playerRatings.id });
    return deleted.length > 0;
  }

  async clearNote(subjectId: string, ratingId: string) {
    const updated = await db
      .update(playerRatings)
      // Keep updated_at: the rater didn't change their rating.
      .set({ note: null, updatedAt: sql`${playerRatings.updatedAt}` })
      .where(and(eq(playerRatings.id, ratingId), eq(playerRatings.subjectId, subjectId)))
      .returning({ id: playerRatings.id });
    return updated.length > 0;
  }

  async findRatingSubject(ratingId: string) {
    const [row] = await db
      .select({ subjectId: playerRatings.subjectId })
      .from(playerRatings)
      .where(eq(playerRatings.id, ratingId));
    return row?.subjectId;
  }

  async setImage(userId: string, url: string) {
    await db.update(user).set({ image: url }).where(eq(user.id, userId));
  }
}
