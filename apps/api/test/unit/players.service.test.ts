import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { normalizeNote, PlayersService } from '../../src/players/players.service';
import { FakeImageStorage } from '../helpers/fake-image-storage';
import { FakePlayersRepository } from '../helpers/fake-players-repository';

describe('PlayersService', () => {
  let repo: FakePlayersRepository;
  let images: FakeImageStorage;
  let service: PlayersService;
  beforeEach(() => {
    repo = new FakePlayersRepository();
    images = new FakeImageStorage();
    service = new PlayersService(repo, images);
  });

  const attribute = (profile: Awaited<ReturnType<PlayersService['profile']>>, key: string) =>
    profile.categories.flatMap((c) => c.attributes).find((a) => a.key === key)!;

  it("averages the player's own rating with everyone else's", async () => {
    const sam = repo.addPlayer('Sam');
    const ada = repo.addPlayer('Ada');
    await service.rate(sam.id, sam.id, 'pace.acceleration', { stars: 5 });
    const profile = await service.rate(ada.id, sam.id, 'pace.acceleration', { stars: 2, note: 'Slow off the mark' });

    expect(attribute(profile, 'pace.acceleration')).toMatchObject({ average: 3.5, count: 2, myRating: { stars: 2, note: 'Slow off the mark' } });
    expect(profile.isMe).toBe(false);
  });

  it('replaces the rater’s earlier rating instead of adding a second', async () => {
    const sam = repo.addPlayer();
    await service.rate(sam.id, sam.id, 'pace.acceleration', { stars: 1 });
    const profile = await service.rate(sam.id, sam.id, 'pace.acceleration', { stars: 4 });
    expect(attribute(profile, 'pace.acceleration')).toMatchObject({ average: 4, count: 1 });
  });

  it('trims notes and stores blank ones as no note', async () => {
    expect(normalizeNote('  great run  ')).toBe('great run');
    expect(normalizeNote('   ')).toBeNull();
    expect(normalizeNote(undefined)).toBeNull();
    const sam = repo.addPlayer();
    await service.rate(sam.id, sam.id, 'pace.acceleration', { stars: 3, note: '   ' });
    expect(repo.ratings[0].note).toBeNull();
  });

  it('answers 404 for a player who does not exist', async () => {
    const sam = repo.addPlayer();
    await expect(service.profile(sam.id, randomUUID())).rejects.toThrow(NotFoundException);
    await expect(service.rate(sam.id, randomUUID(), 'pace.acceleration', { stars: 3 })).rejects.toThrow(NotFoundException);
  });

  it('deletes only the caller’s rating, and succeeds when there is none', async () => {
    const sam = repo.addPlayer();
    const ada = repo.addPlayer();
    await repo.rate(sam.id, sam.id, 'pace.acceleration', 5);
    await repo.rate(ada.id, sam.id, 'pace.acceleration', 3);

    const profile = await service.unrate(ada.id, sam.id, 'pace.acceleration');
    expect(attribute(profile, 'pace.acceleration')).toMatchObject({ average: 5, count: 1, myRating: null });
    await expect(service.unrate(ada.id, sam.id, 'pace.acceleration')).resolves.toBeDefined();
  });

  it('lets the subject clear a note on their profile and keeps the stars', async () => {
    const sam = repo.addPlayer();
    const ada = repo.addPlayer();
    await repo.rate(ada.id, sam.id, 'pace.acceleration', 2, 'rude note');

    await service.clearNote(sam.id, repo.ratings[0].id);
    expect(repo.ratings[0]).toMatchObject({ stars: 2, note: null });
  });

  it('refuses to clear a note on someone else’s profile, even the rater’s own', async () => {
    const sam = repo.addPlayer();
    const ada = repo.addPlayer();
    await repo.rate(ada.id, sam.id, 'pace.acceleration', 2, 'kept');

    await expect(service.clearNote(ada.id, repo.ratings[0].id)).rejects.toThrow(ForbiddenException);
    await expect(service.clearNote(sam.id, randomUUID())).rejects.toThrow(NotFoundException);
    expect(repo.ratings[0].note).toBe('kept');
  });

  it('signs avatar uploads for the caller', () => {
    expect(service.avatarSignature('u1').fields.public_id).toBe('u1');
    expect(images.signed).toEqual(['u1']);
  });

  it('saves only the caller’s own uploaded avatar URL', async () => {
    const sam = repo.addPlayer();
    const ada = repo.addPlayer();
    await expect(service.setAvatar(sam.id, `https://images.test/avatars/${ada.id}.png`)).rejects.toThrow(BadRequestException);
    await expect(service.setAvatar(sam.id, 'https://evil.test/x.png')).rejects.toThrow(BadRequestException);

    const profile = await service.setAvatar(sam.id, `https://images.test/avatars/${sam.id}.png`);
    expect(profile.image).toBe(`https://images.test/avatars/${sam.id}.png`);
  });

  it('reads accounts for admins and for the player themselves', async () => {
    const sam = repo.addPlayer('Sam');
    const account = { ...sam, email: `${sam.id}@example.test`, createdAt: new Date(0) };
    await expect(service.accounts()).resolves.toEqual([account]);
    await expect(service.account(sam.id)).resolves.toEqual(account);
    await expect(service.account(randomUUID())).rejects.toBeInstanceOf(NotFoundException);
  });
});
