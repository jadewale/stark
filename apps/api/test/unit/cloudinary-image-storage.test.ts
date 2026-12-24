import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CloudinaryImageStorage } from '../../src/images/cloudinary-image-storage';

const storage = new CloudinaryImageStorage(
  { cloudName: 'demo', apiKey: 'key123', apiSecret: 'shh', folder: 'stark' },
  () => 1_700_000_000_500,
);

describe('CloudinaryImageStorage', () => {
  it('signs an overwriting image upload into <folder>/avatars named by user id', () => {
    const sig = storage.signAvatarUpload('user-1');
    expect(sig).toMatchObject({
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      maxFileBytes: 5 * 1024 * 1024,
      fields: { api_key: 'key123', folder: 'stark/avatars', public_id: 'user-1', overwrite: 'true', timestamp: '1700000000' },
    });
    // Cloudinary's rule: sorted k=v pairs joined by &, then the secret, SHA-1. api_key is not signed.
    const payload = `allowed_formats=${sig.fields.allowed_formats}&folder=stark/avatars&overwrite=true&public_id=user-1&timestamp=1700000000`;
    expect(sig.fields.signature).toBe(createHash('sha1').update(`${payload}shh`).digest('hex'));
    expect(sig.fields.allowed_formats.split(',')).toEqual(sig.allowedFormats);
  });

  it("accepts only the user's own avatar in our cloud and folder", () => {
    const ok = 'https://res.cloudinary.com/demo/image/upload/v1712345678/stark/avatars/user-1.jpg';
    expect(storage.isAvatarUrl(ok, 'user-1')).toBe(true);
    expect(storage.isAvatarUrl('https://res.cloudinary.com/demo/image/upload/stark/avatars/user-1.png', 'user-1')).toBe(true);

    expect(storage.isAvatarUrl(ok, 'user-2')).toBe(false);
    expect(storage.isAvatarUrl(ok.replace('/demo/', '/other/'), 'user-1')).toBe(false);
    expect(storage.isAvatarUrl(ok.replace('stark/avatars', 'stark/other'), 'user-1')).toBe(false);
    expect(storage.isAvatarUrl(ok.replace('https:', 'http:'), 'user-1')).toBe(false);
    expect(storage.isAvatarUrl(ok.replace('.jpg', '.svg'), 'user-1')).toBe(false);
    expect(storage.isAvatarUrl(`${ok}?x=1`, 'user-1')).toBe(false);
    expect(storage.isAvatarUrl('https://res.cloudinary.com/demo/image/upload/c_fill/stark/avatars/user-1.jpg', 'user-1')).toBe(false);
  });
});
