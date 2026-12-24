import { randomUUID } from 'node:crypto';
import type { AttributeKey, StarRating } from '@stark/shared';
import type { Player, PlayerAccount, PlayersRepository, RatingInput } from '../../src/players/players.repository';

type StoredRating = RatingInput & { id: string; updatedAt: Date };

/** In-memory PlayersRepository. Averages the same way the SQL does. */
export class FakePlayersRepository implements PlayersRepository {
  players = new Map<string, Player>();
  ratings: StoredRating[] = [];

  addPlayer(name = 'Player', image: string | null = null): Player {
    const player = { id: randomUUID(), name, image };
    this.players.set(player.id, player);
    return player;
  }

  async findPlayer(id: string) {
    return this.players.get(id);
  }

  /** Accounts derive from `players`: email `<id>@example.test`, created at the epoch. */
  async findAccount(id: string) {
    const player = this.players.get(id);
    return player && account(player);
  }

  async listAccounts() {
    return [...this.players.values()].map(account);
  }

  async attributeStats(subjectId: string, viewerId: string) {
    const groups = new Map<string, StoredRating[]>();
    for (const r of this.ratings.filter((r) => r.subjectId === subjectId)) {
      groups.set(r.attributeKey, [...(groups.get(r.attributeKey) ?? []), r]);
    }
    return [...groups].map(([attributeKey, rs]) => {
      const mine = rs.find((r) => r.raterId === viewerId);
      return {
        attributeKey,
        average: rs.reduce((sum, r) => sum + r.stars, 0) / rs.length,
        count: rs.length,
        mine: mine ? { id: mine.id, stars: mine.stars, note: mine.note } : null,
      };
    });
  }

  async attributeAverages(subjectIds: string[]) {
    const groups = new Map<string, StoredRating[]>();
    for (const r of this.ratings.filter((r) => subjectIds.includes(r.subjectId))) {
      const key = `${r.subjectId} ${r.attributeKey}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.values()].map((rs) => ({
      subjectId: rs[0].subjectId,
      attributeKey: rs[0].attributeKey,
      average: rs.reduce((sum, r) => sum + r.stars, 0) / rs.length,
      count: rs.length,
    }));
  }

  async listRatings(subjectId: string, attributeKey: AttributeKey) {
    return this.ratings
      .filter((r) => r.subjectId === subjectId && r.attributeKey === attributeKey)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .map((r) => {
        const rater = this.players.get(r.raterId)!;
        return { id: r.id, raterId: r.raterId, raterName: rater.name, raterImage: rater.image, stars: r.stars, note: r.note, updatedAt: r.updatedAt };
      });
  }

  async upsertRating(input: RatingInput) {
    const existing = this.find(input.raterId, input.subjectId, input.attributeKey);
    if (existing) Object.assign(existing, { stars: input.stars, note: input.note, updatedAt: new Date() });
    else this.ratings.push({ ...input, id: randomUUID(), updatedAt: new Date() });
  }

  async deleteRating(raterId: string, subjectId: string, attributeKey: AttributeKey) {
    const existing = this.find(raterId, subjectId, attributeKey);
    this.ratings = this.ratings.filter((r) => r !== existing);
    return !!existing;
  }

  async clearNote(subjectId: string, ratingId: string) {
    const rating = this.ratings.find((r) => r.id === ratingId && r.subjectId === subjectId);
    if (rating) rating.note = null;
    return !!rating;
  }

  async findRatingSubject(ratingId: string) {
    return this.ratings.find((r) => r.id === ratingId)?.subjectId;
  }

  async setImage(userId: string, url: string) {
    this.players.get(userId)!.image = url;
  }

  rate(raterId: string, subjectId: string, attributeKey: AttributeKey, stars: StarRating, note: string | null = null) {
    return this.upsertRating({ raterId, subjectId, attributeKey, stars, note });
  }

  private find(raterId: string, subjectId: string, attributeKey: string) {
    return this.ratings.find((r) => r.raterId === raterId && r.subjectId === subjectId && r.attributeKey === attributeKey);
  }
}

const account = (p: Player): PlayerAccount => ({ ...p, email: `${p.id}@example.test`, createdAt: new Date(0) });
