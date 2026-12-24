// The app's only view of image hosting. Swap the provider by adding another implementation.
import type { AvatarUploadSignature } from '@stark/shared';

export const IMAGE_STORAGE = Symbol('ImageStorage');

export interface ImageStorage {
  /** Signs a direct browser upload of `userId`'s avatar, overwriting any earlier one. */
  signAvatarUpload(userId: string): AvatarUploadSignature;
  /** True only for a URL this storage serves as `userId`'s avatar, so nobody can point their avatar elsewhere. */
  isAvatarUrl(url: string, userId: string): boolean;
}
