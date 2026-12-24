import type { AvatarUploadSignature } from '@stark/shared';
import type { ImageStorage } from '../../src/images/image-storage';

/** ImageStorage that signs nothing: accepts only https://images.test/avatars/<userId>.png. */
export class FakeImageStorage implements ImageStorage {
  signed: string[] = [];

  signAvatarUpload(userId: string): AvatarUploadSignature {
    this.signed.push(userId);
    return {
      uploadUrl: 'https://images.test/upload',
      maxFileBytes: 1024,
      allowedFormats: ['png'],
      fields: {
        api_key: 'fake-key',
        timestamp: '1700000000',
        signature: `signed-${userId}`,
        folder: 'fake/avatars',
        public_id: userId,
        overwrite: 'true',
        allowed_formats: 'png',
      },
    };
  }

  isAvatarUrl(url: string, userId: string) {
    return url === `https://images.test/avatars/${userId}.png`;
  }
}
