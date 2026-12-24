// DrizzlePlayersRepository uses the shared db, so it can't join withRollback. Users created here are
// deleted in afterEach and their ratings cascade.
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { db, schema } from '../../src/db';
import { DrizzlePlayersRepository } from '../../src/players/players.repository';
import { expectConstraint } from '../helpers/db';
import { insertUser } from '../helpers/factories';

const repo = new DrizzlePlayersRepository();
const users: string[] = [];

async function player(name = 'Player', image: string | null = null) {
  const u = await insertUser(db, { name, image });
  users.push(u.id);
  return u;
}

afterEach(async () => {
  await db.delete(schema.user).where(inArray(schema.user.id, users.splice(0)));
});

describe('DrizzlePlayersRepository', () => {
  it('finds a player by id with their picture', async () => {
    const sam = await player('Sam', 'https://example.test/sam.png');
    expect(await repo.findPlayer(sam.id)).toEqual({ id: sam.id, name: 'Sam', image: 'https://example.test/sam.png' });
  });

  it('averages and counts each attribute in SQL, with the viewer’s own rating', async () => {
    const [sam, ada, bo] = [await player('Sam'), await player('Ada'), await player('Bo')];
    await repo.upsertRating({ raterId: sam.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 5, note: null });
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 2, note: 'meh' });
    await repo.upsertRating({ raterId: bo.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 4, note: null });
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'defending.tackling', stars: 3, note: null });
    // A rating of someone else must not leak into Sam's stats.
    await repo.upsertRating({ raterId: sam.id, subjectId: ada.id, attributeKey: 'pace.acceleration', stars: 1, note: null });

    const stats = await repo.attributeStats(sam.id, ada.id);
    const byKey = Object.fromEntries(stats.map((s) => [s.attributeKey, s]));
    expect(byKey['pace.acceleration']).toMatchObject({ average: 11 / 3, count: 3, mine: { stars: 2, note: 'meh' } });
    expect(byKey['defending.tackling']).toMatchObject({ average: 3, count: 1, mine: { stars: 3, note: null } });
    expect(stats).toHaveLength(2);

    const asBo = await repo.attributeStats(sam.id, bo.id);
    expect(asBo.find((s) => s.attributeKey === 'defending.tackling')!.mine).toBeNull();
  });

  it('averages many players at once, per subject and attribute, leaving out unrated players', async () => {
    const [sam, ada, bo, unrated] = [await player(), await player(), await player(), await player()];
    await repo.upsertRating({ raterId: sam.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 5, note: null });
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 2, note: null });
    await repo.upsertRating({ raterId: sam.id, subjectId: ada.id, attributeKey: 'pace.acceleration', stars: 4, note: null });
    await repo.upsertRating({ raterId: sam.id, subjectId: ada.id, attributeKey: 'defending.tackling', stars: 1, note: null });
    // Bo is rated but not asked for.
    await repo.upsertRating({ raterId: sam.id, subjectId: bo.id, attributeKey: 'pace.acceleration', stars: 3, note: null });

    const rows = await repo.attributeAverages([sam.id, ada.id, unrated.id]);
    const sorted = rows.map((r) => [r.subjectId, r.attributeKey, r.average, r.count]).sort((a, b) => String(a).localeCompare(String(b)));
    expect(sorted).toEqual(
      [
        [sam.id, 'pace.acceleration', 3.5, 2],
        [ada.id, 'pace.acceleration', 4, 1],
        [ada.id, 'defending.tackling', 1, 1],
      ].sort((a, b) => String(a).localeCompare(String(b))),
    );
    expect(await repo.attributeAverages([])).toEqual([]);
  });

  it('upserts: a second rating of the same attribute replaces the first', async () => {
    const [sam, ada] = [await player(), await player()];
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 1, note: 'first' });
    const [before] = await repo.listRatings(sam.id, 'pace.acceleration');
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 4, note: null });

    const ratings = await repo.listRatings(sam.id, 'pace.acceleration');
    expect(ratings).toHaveLength(1);
    expect(ratings[0]).toMatchObject({ id: before.id, stars: 4, note: null });
    expect(ratings[0].updatedAt.getTime()).toBeGreaterThanOrEqual(before.updatedAt.getTime());
  });

  it('allows one rating per rater, subject and attribute', async () => {
    const [sam, ada] = [await player(), await player()];
    const row = { raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 3 };
    await db.insert(schema.playerRatings).values(row);
    await expectConstraint(db.insert(schema.playerRatings).values(row), 'player_ratings_rater_subject_attribute');
  });

  it('rejects stars outside 1–5 in the database', async () => {
    const sam = await player();
    const row = { raterId: sam.id, subjectId: sam.id, attributeKey: 'pace.acceleration' };
    await expectConstraint(db.insert(schema.playerRatings).values({ ...row, stars: 0 }), 'player_ratings_stars_range');
    await expectConstraint(db.insert(schema.playerRatings).values({ ...row, stars: 6 }), 'player_ratings_stars_range');
  });

  it('lists ratings with rater name and picture, most recently updated first', async () => {
    const [sam, ada, bo] = [await player('Sam'), await player('Ada', 'https://example.test/ada.png'), await player('Bo')];
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'passing.ground_pass', stars: 5, note: 'pinged it' });
    await repo.upsertRating({ raterId: bo.id, subjectId: sam.id, attributeKey: 'passing.ground_pass', stars: 3, note: null });

    const ratings = await repo.listRatings(sam.id, 'passing.ground_pass');
    expect(ratings.map((r) => [r.raterName, r.raterImage, r.stars, r.note])).toEqual([
      ['Bo', null, 3, null],
      ['Ada', 'https://example.test/ada.png', 5, 'pinged it'],
    ]);
  });

  it("deletes only the rater's own rating", async () => {
    const [sam, ada] = [await player(), await player()];
    await repo.upsertRating({ raterId: sam.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 5, note: null });
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 2, note: null });

    expect(await repo.deleteRating(ada.id, sam.id, 'pace.acceleration')).toBe(true);
    expect(await repo.deleteRating(ada.id, sam.id, 'pace.acceleration')).toBe(false);
    expect((await repo.listRatings(sam.id, 'pace.acceleration')).map((r) => r.raterId)).toEqual([sam.id]);
  });

  it('clears a note only for the subject, keeping stars and updated_at', async () => {
    const [sam, ada] = [await player(), await player()];
    await repo.upsertRating({ raterId: ada.id, subjectId: sam.id, attributeKey: 'pace.acceleration', stars: 2, note: 'rude' });
    const [rating] = await repo.listRatings(sam.id, 'pace.acceleration');

    expect(await repo.clearNote(ada.id, rating.id)).toBe(false);
    expect(await repo.findRatingSubject(rating.id)).toBe(sam.id);
    expect(await repo.clearNote(sam.id, rating.id)).toBe(true);

    const [after] = await repo.listRatings(sam.id, 'pace.acceleration');
    expect(after).toMatchObject({ stars: 2, note: null });
    expect(after.updatedAt).toEqual(rating.updatedAt);
  });

  it("sets the user's image", async () => {
    const sam = await player();
    await repo.setImage(sam.id, 'https://example.test/new.png');
    expect((await repo.findPlayer(sam.id))!.image).toBe('https://example.test/new.png');
  });

  it('reads account details, with email, one or all', async () => {
    const sam = await player('Sam');
    const account = { id: sam.id, name: 'Sam', image: null, email: sam.email, createdAt: sam.createdAt };
    await expect(repo.findAccount(sam.id)).resolves.toEqual(account);
    expect(await repo.listAccounts()).toContainEqual(account);
    await expect(repo.findAccount(crypto.randomUUID())).resolves.toBeUndefined();
  });
});
