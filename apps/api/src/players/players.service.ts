import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AttributeKey, AttributeRating, AvatarUploadSignature, PlayerProfile, StarRating } from '@stark/shared';
import { IMAGE_STORAGE, type ImageStorage } from '../images/image-storage';
import { PLAYERS_REPOSITORY, type PlayerAccount, type PlayersRepository } from './players.repository';
import { buildProfile } from './profile';

/** A blank note is no note. Length is checked by the DTO. */
export function normalizeNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class PlayersService {
  constructor(
    @Inject(PLAYERS_REPOSITORY) private readonly repo: PlayersRepository,
    @Inject(IMAGE_STORAGE) private readonly images: ImageStorage,
  ) {}

  async profile(viewerId: string, subjectId: string): Promise<PlayerProfile> {
    const player = await this.requirePlayer(subjectId);
    return buildProfile(player, viewerId, await this.repo.attributeStats(subjectId, viewerId));
  }

  async ratings(subjectId: string, key: AttributeKey): Promise<AttributeRating[]> {
    await this.requirePlayer(subjectId);
    const rows = await this.repo.listRatings(subjectId, key);
    return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
  }

  async rate(raterId: string, subjectId: string, key: AttributeKey, body: { stars: StarRating; note?: string | null }) {
    await this.requirePlayer(subjectId);
    await this.repo.upsertRating({ raterId, subjectId, attributeKey: key, stars: body.stars, note: normalizeNote(body.note) });
    return this.profile(raterId, subjectId);
  }

  /** Idempotent: deleting a rating that isn't there still returns the profile. */
  async unrate(raterId: string, subjectId: string, key: AttributeKey) {
    await this.requirePlayer(subjectId);
    await this.repo.deleteRating(raterId, subjectId, key);
    return this.profile(raterId, subjectId);
  }

  /** Only the player a rating is about can clear its note. */
  async clearNote(subjectId: string, ratingId: string): Promise<void> {
    if (await this.repo.clearNote(subjectId, ratingId)) return;
    const owner = await this.repo.findRatingSubject(ratingId);
    if (!owner) throw new NotFoundException('Rating not found');
    throw new ForbiddenException('You can only clear notes on your own profile');
  }

  /** Every player's account. For admins only: it includes emails. */
  accounts(): Promise<PlayerAccount[]> {
    return this.repo.listAccounts();
  }

  /** A player's own account details. */
  async account(id: string): Promise<PlayerAccount> {
    const account = await this.repo.findAccount(id);
    if (!account) throw new NotFoundException('Player not found');
    return account;
  }

  avatarSignature(userId: string): AvatarUploadSignature {
    return this.images.signAvatarUpload(userId);
  }

  async setAvatar(userId: string, url: string): Promise<PlayerProfile> {
    if (!this.images.isAvatarUrl(url, userId)) throw new BadRequestException('url must be your uploaded avatar');
    await this.repo.setImage(userId, url);
    return this.profile(userId, userId);
  }

  private async requirePlayer(id: string) {
    const player = await this.repo.findPlayer(id);
    if (!player) throw new NotFoundException('Player not found');
    return player;
  }
}
