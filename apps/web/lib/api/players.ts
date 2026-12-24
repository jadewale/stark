import type {
  AttributeKey,
  AttributeRating,
  AvatarUploadSignature,
  PlayerProfile,
  RateAttributeRequest,
  SetAvatarRequest,
} from '@stark/shared';
import { apiClient, type ApiClient } from './client';
import { ApiError, extractApiErrorMessage } from './error';

/** Client-side cap matching the product limit (also enforced by the signed upload). */
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AVATAR_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);

function avatarFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx === -1 ? '' : fileName.slice(idx + 1).toLowerCase();
}

export interface AvatarUploadResult {
  secure_url: string;
}

export interface AvatarUploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

/**
 * Provider interface for direct-to-storage avatar uploads (Cloudinary by default).
 * Keeps components free of `fetch` / `XMLHttpRequest` and lets tests swap in a fake.
 */
export interface AvatarCloudUploader {
  upload(
    signature: AvatarUploadSignature,
    file: File,
    options?: AvatarUploadOptions,
  ): Promise<AvatarUploadResult>;
}

export function validateAvatarFile(file: File, maxBytes = MAX_AVATAR_BYTES): string | null {
  const mime = file.type.trim().toLowerCase();
  const extension = avatarFileExtension(file.name);
  const allowed = mime
    ? ALLOWED_AVATAR_MIME_TYPES.has(mime)
    : ALLOWED_AVATAR_EXTENSIONS.has(extension);
  if (!allowed) {
    return 'Please choose a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size <= 0) {
    return 'That image file appears to be empty.';
  }
  if (file.size > maxBytes) {
    const maxMb = Number((maxBytes / (1024 * 1024)).toFixed(1));
    return `Image must be ${maxMb}MB or smaller.`;
  }
  return null;
}

export class XhrAvatarCloudUploader implements AvatarCloudUploader {
  upload(
    signature: AvatarUploadSignature,
    file: File,
    options?: AvatarUploadOptions,
  ): Promise<AvatarUploadResult> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(signature.fields)) {
        formData.append(key, value);
      }
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', signature.uploadUrl, true);

      const onAbort = () => xhr.abort();
      if (options?.signal) {
        if (options.signal.aborted) {
          reject(new Error('Upload cancelled.'));
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      const cleanup = () => {
        options?.signal?.removeEventListener('abort', onAbort);
      };

      xhr.upload.onprogress = (event) => {
        if (!options?.onProgress || !event.lengthComputable || event.total <= 0) return;
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        options.onProgress(pct);
      };

      xhr.onload = () => {
        cleanup();
        let parsed: unknown;
        try {
          parsed = xhr.responseText ? (JSON.parse(xhr.responseText) as unknown) : undefined;
        } catch {
          parsed = xhr.responseText;
        }

        if (xhr.status < 200 || xhr.status >= 300) {
          const cloudinaryMessage =
            parsed &&
            typeof parsed === 'object' &&
            'error' in parsed &&
            parsed.error &&
            typeof parsed.error === 'object' &&
            'message' in parsed.error &&
            typeof parsed.error.message === 'string'
              ? parsed.error.message
              : null;

          reject(
            new ApiError({
              status: xhr.status,
              message:
                cloudinaryMessage ??
                extractApiErrorMessage(parsed, `Image upload failed (${xhr.status})`),
              body: parsed,
            }),
          );
          return;
        }

        const secureUrl =
          parsed &&
          typeof parsed === 'object' &&
          'secure_url' in parsed &&
          typeof parsed.secure_url === 'string'
            ? parsed.secure_url
            : null;

        if (!secureUrl) {
          reject(new Error('Image upload succeeded but did not return an image URL.'));
          return;
        }

        options?.onProgress?.(100);
        resolve({ secure_url: secureUrl });
      };

      xhr.onerror = () => {
        cleanup();
        reject(new Error('Network error while uploading image. Please try again.'));
      };

      xhr.onabort = () => {
        cleanup();
        reject(new Error('Upload cancelled.'));
      };

      xhr.send(formData);
    });
  }
}

export const defaultAvatarCloudUploader: AvatarCloudUploader = new XhrAvatarCloudUploader();

/** Dev mock: skip Cloudinary and keep a local preview URL for the uploaded file. */
export class MockAvatarCloudUploader implements AvatarCloudUploader {
  async upload(
    _signature: AvatarUploadSignature,
    file: File,
    options?: AvatarUploadOptions,
  ): Promise<AvatarUploadResult> {
    options?.onProgress?.(35);
    await new Promise((resolve) => setTimeout(resolve, 180));
    options?.onProgress?.(100);
    return { secure_url: URL.createObjectURL(file) };
  }
}

const useMockAvatarUpload =
  process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_MOCK_API === '1';

export function createPlayersApi(
  client: ApiClient = apiClient,
  cloudUploader: AvatarCloudUploader = useMockAvatarUpload
    ? new MockAvatarCloudUploader()
    : defaultAvatarCloudUploader,
) {
  return {
    getMe(signal?: AbortSignal): Promise<PlayerProfile> {
      return client.get<PlayerProfile>('/api/players/me', { signal });
    },

    getById(playerId: string, signal?: AbortSignal): Promise<PlayerProfile> {
      return client.get<PlayerProfile>(`/api/players/${encodeURIComponent(playerId)}`, { signal });
    },

    getAttributeRatings(
      playerId: string,
      attributeKey: AttributeKey,
      signal?: AbortSignal,
    ): Promise<AttributeRating[]> {
      return client.get<AttributeRating[]>(
        `/api/players/${encodeURIComponent(playerId)}/attributes/${encodeURIComponent(attributeKey)}/ratings`,
        { signal },
      );
    },

    rateAttribute(
      playerId: string,
      attributeKey: AttributeKey,
      body: RateAttributeRequest,
    ): Promise<PlayerProfile> {
      return client.put<PlayerProfile, RateAttributeRequest>(
        `/api/players/${encodeURIComponent(playerId)}/ratings/${encodeURIComponent(attributeKey)}`,
        body,
      );
    },

    deleteRating(playerId: string, attributeKey: AttributeKey): Promise<PlayerProfile> {
      return client.delete<PlayerProfile>(
        `/api/players/${encodeURIComponent(playerId)}/ratings/${encodeURIComponent(attributeKey)}`,
      );
    },

    deleteOwnNote(ratingId: string): Promise<void> {
      return client.delete<void>(`/api/players/me/notes/${encodeURIComponent(ratingId)}`);
    },

    requestAvatarSignature(): Promise<AvatarUploadSignature> {
      return client.post<AvatarUploadSignature>('/api/players/me/avatar/signature');
    },

    setAvatar(body: SetAvatarRequest): Promise<PlayerProfile> {
      return client.put<PlayerProfile, SetAvatarRequest>('/api/players/me/avatar', body);
    },

    async uploadAvatar(file: File, options?: AvatarUploadOptions): Promise<PlayerProfile> {
      const preflightError = validateAvatarFile(file, MAX_AVATAR_BYTES);
      if (preflightError) {
        throw new Error(preflightError);
      }

      const signature = await this.requestAvatarSignature();

      const serverLimitError = validateAvatarFile(file, signature.maxFileBytes);
      if (serverLimitError) {
        throw new Error(serverLimitError);
      }

      const uploaded = await cloudUploader.upload(signature, file, options);
      return this.setAvatar({ url: uploaded.secure_url });
    },
  };
}

export type PlayersApi = ReturnType<typeof createPlayersApi>;

export const playersApi: PlayersApi = createPlayersApi();
