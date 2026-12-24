import { createHash } from 'node:crypto';
import type { AvatarUploadSignature } from '@stark/shared';
import type { ImageStorage } from './image-storage';

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string; folder: string };

const ALLOWED_FORMATS = ['jpg', 'png', 'webp', 'gif'];
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Signed direct uploads to Cloudinary: https://cloudinary.com/documentation/authentication_signatures */
export class CloudinaryImageStorage implements ImageStorage {
  constructor(
    private readonly cfg: CloudinaryConfig,
    private readonly now: () => number = Date.now,
  ) {}

  private get avatarFolder() {
    return `${this.cfg.folder}/avatars`;
  }

  signAvatarUpload(userId: string): AvatarUploadSignature {
    const signed = {
      allowed_formats: ALLOWED_FORMATS.join(','),
      folder: this.avatarFolder,
      overwrite: 'true' as const,
      public_id: userId,
      timestamp: String(Math.floor(this.now() / 1000)),
    };
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/image/upload`,
      maxFileBytes: MAX_AVATAR_BYTES,
      allowedFormats: ALLOWED_FORMATS,
      fields: { ...signed, api_key: this.cfg.apiKey, signature: this.sign(signed) },
    };
  }

  isAvatarUrl(url: string, userId: string): boolean {
    const pattern = new RegExp(
      `^https://res\\.cloudinary\\.com/${escape(this.cfg.cloudName)}/image/upload/(v\\d+/)?` +
        `${escape(this.avatarFolder)}/${escape(userId)}\\.(${ALLOWED_FORMATS.join('|')})$`,
    );
    return pattern.test(url);
  }

  /** SHA-1 of the params sorted by name as k=v pairs joined by &, followed by the API secret. */
  private sign(params: Record<string, string>): string {
    const payload = Object.keys(params)
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return createHash('sha1').update(payload + this.cfg.apiSecret).digest('hex');
  }
}
