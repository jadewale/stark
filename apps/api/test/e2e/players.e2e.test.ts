// Players API over HTTP. getSession is stubbed to sign in as a real user row; users created here are
// deleted in afterEach and their ratings cascade.
import type { PlayerProfile } from '@stark/shared';
import { inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { auth, type Session } from '../../src/auth/auth';
import { db, schema } from '../../src/db';
import { IMAGE_STORAGE, type ImageStorage } from '../../src/images/image-storage';
import { insertUser } from '../helpers/factories';
import { FakeImageStorage } from '../helpers/fake-image-storage';
import { createTestApp } from '../helpers/test-app';

let t: Awaited<ReturnType<typeof createTestApp>>;
const users: string[] = [];

beforeAll(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.delete(schema.user).where(inArray(schema.user.id, users.splice(0)));
});
afterAll(() => t.app.close());

async function player(name = 'Player') {
  const u = await insertUser(db, { name });
  users.push(u.id);
  return u;
}

function signInAs(user: { id: string }) {
  vi.spyOn(auth.api, 'getSession').mockResolvedValue({ user, session: { id: 's' } } as unknown as Session as never);
}

const attribute = (p: PlayerProfile, key: string) => p.categories.flatMap((c) => c.attributes).find((a) => a.key === key)!;

describe('players API', () => {
  it('answers 401 on every endpoint when signed out', async () => {
    const id = randomUUID();
    await t.http.get('/api/players/me').expect(401);
    await t.http.get(`/api/players/${id}`).expect(401);
    await t.http.get(`/api/players/${id}/attributes/pace.acceleration/ratings`).expect(401);
    await t.http.put(`/api/players/${id}/ratings/pace.acceleration`).send({ stars: 3 }).expect(401);
    await t.http.delete(`/api/players/${id}/ratings/pace.acceleration`).expect(401);
    await t.http.delete(`/api/players/me/notes/${id}`).expect(401);
    await t.http.post('/api/players/me/avatar/signature').expect(401);
    await t.http.put('/api/players/me/avatar').send({ url: 'https://x.test/a.png' }).expect(401);
  });

  it('GET /api/players/me returns an unrated profile with every category', async () => {
    const sam = await player('Sam');
    signInAs(sam);
    const res = await t.http.get('/api/players/me').expect(200);
    expect(res.body).toMatchObject({ id: sam.id, name: 'Sam', image: null, overall: null, isMe: true });
    expect(res.body.categories.map((c: { key: string }) => c.key)).toEqual(['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physicality']);
  });

  it('rates yourself and others, averaging everyone, as JSON or a form', async () => {
    const [sam, ada] = [await player('Sam'), await player('Ada')];
    signInAs(sam);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 5 }).expect(200);

    signInAs(ada);
    const res = await t.http
      .put(`/api/players/${sam.id}/ratings/pace.acceleration`)
      .type('form')
      .send({ stars: '2', note: '  Slow off the mark  ' })
      .expect(200);
    const profile = res.body as PlayerProfile;
    expect(profile.isMe).toBe(false);
    expect(attribute(profile, 'pace.acceleration')).toMatchObject({ average: 3.5, count: 2, myRating: { stars: 2, note: 'Slow off the mark' } });
    expect(profile.overall).toBe(3.5);

    const ratings = await t.http.get(`/api/players/${sam.id}/attributes/pace.acceleration/ratings`).expect(200);
    expect(ratings.body.map((r: { raterName: string; stars: number; note: string | null }) => [r.raterName, r.stars, r.note])).toEqual([
      ['Ada', 2, 'Slow off the mark'],
      ['Sam', 5, null],
    ]);
    expect(Date.parse(ratings.body[0].updatedAt)).not.toBeNaN();
  });

  it('answers 400 for an unknown attribute key, bad stars, a long note or a non-UUID id', async () => {
    const sam = await player();
    signInAs(sam);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.teleport`).send({ stars: 3 }).expect(400);
    await t.http.get(`/api/players/${sam.id}/attributes/pace/ratings`).expect(400);
    await t.http.delete(`/api/players/${sam.id}/ratings/nope`).expect(400);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 6 }).expect(400);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 2.5 }).expect(400);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({}).expect(400);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 3, note: 'x'.repeat(281) }).expect(400);
    await t.http.get('/api/players/not-a-uuid').expect(400);
  });

  it('answers 404 for a player who does not exist', async () => {
    signInAs(await player());
    await t.http.get(`/api/players/${randomUUID()}`).expect(404);
    await t.http.put(`/api/players/${randomUUID()}/ratings/pace.acceleration`).send({ stars: 3 }).expect(404);
  });

  it('DELETE removes only your own rating', async () => {
    const [sam, ada] = [await player(), await player()];
    signInAs(sam);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 5 }).expect(200);
    signInAs(ada);
    await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 1 }).expect(200);

    const res = await t.http.delete(`/api/players/${sam.id}/ratings/pace.acceleration`).expect(200);
    expect(attribute(res.body, 'pace.acceleration')).toMatchObject({ average: 5, count: 1, myRating: null });
    await t.http.delete(`/api/players/${sam.id}/ratings/pace.acceleration`).expect(200);
  });

  it('lets the subject clear a note on their profile, and nobody else', async () => {
    const [sam, ada] = [await player(), await player()];
    signInAs(ada);
    const rated = await t.http.put(`/api/players/${sam.id}/ratings/pace.acceleration`).send({ stars: 2, note: 'rude' }).expect(200);
    const ratingId = attribute(rated.body, 'pace.acceleration').myRating!.id;

    await t.http.delete(`/api/players/me/notes/${ratingId}`).expect(403);
    await t.http.delete(`/api/players/me/notes/${randomUUID()}`).expect(404);

    signInAs(sam);
    await t.http.delete(`/api/players/me/notes/${ratingId}`).expect(204);
    const ratings = await t.http.get(`/api/players/${sam.id}/attributes/pace.acceleration/ratings`).expect(200);
    expect(ratings.body).toMatchObject([{ id: ratingId, stars: 2, note: null }]);
  });

  it('POST /api/players/me/avatar/signature returns the storage signature for the caller', async () => {
    const sam = await player();
    signInAs(sam);
    const fake = new FakeImageStorage();
    const storage = t.app.get<ImageStorage>(IMAGE_STORAGE);
    vi.spyOn(storage, 'signAvatarUpload').mockImplementation((id) => fake.signAvatarUpload(id));

    const res = await t.http.post('/api/players/me/avatar/signature').expect(200);
    expect(res.body).toMatchObject({ uploadUrl: 'https://images.test/upload', fields: { public_id: sam.id, signature: `signed-${sam.id}` } });
    expect(fake.signed).toEqual([sam.id]);
  });

  it('PUT /api/players/me/avatar saves your own uploaded avatar and refuses any other URL', async () => {
    const [sam, ada] = [await player(), await player()];
    signInAs(sam);
    // test-db-env.ts sets CLOUDINARY_CLOUD_NAME=test-cloud and CLOUDINARY_FOLDER=test.
    const own = `https://res.cloudinary.com/test-cloud/image/upload/v1712345678/test/avatars/${sam.id}.jpg`;
    await t.http.put('/api/players/me/avatar').send({ url: own.replace(sam.id, ada.id) }).expect(400);
    await t.http.put('/api/players/me/avatar').send({ url: 'https://evil.test/a.jpg' }).expect(400);
    await t.http.put('/api/players/me/avatar').send({ url: 'not a url' }).expect(400);

    const res = await t.http.put('/api/players/me/avatar').type('form').send({ url: own }).expect(200);
    expect(res.body.image).toBe(own);
  });
});
