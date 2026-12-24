import type { AvatarUploadSignature, PlayerProfile } from '@stark/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarUpload } from '@/components/profile/avatar-upload';
import {
  createPlayersApi,
  type ApiClient,
  type AvatarCloudUploader,
} from '@/lib/api';

function makeSignature(): AvatarUploadSignature {
  return {
    uploadUrl: 'https://api.cloudinary.com/v1_1/stark-cloud/image/upload',
    maxFileBytes: 5 * 1024 * 1024,
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    fields: {
      api_key: 'test-key',
      timestamp: '1735000000',
      signature: 'sig-abc',
      folder: 'stark/avatars',
      public_id: 'player-1',
      overwrite: 'true',
      allowed_formats: 'jpg,jpeg,png,webp',
    },
  };
}

function makeUpdatedProfile(image: string): PlayerProfile {
  return {
    id: 'player-1',
    name: 'Alex Morgan',
    image,
    overall: null,
    isMe: true,
    categories: [],
  };
}

function makeMockApiClient(): {
  client: ApiClient;
  post: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
} {
  const post = vi.fn();
  const put = vi.fn();
  const client: ApiClient = {
    get: vi.fn(),
    post,
    put,
    patch: vi.fn(),
    delete: vi.fn(),
  };
  return { client, post, put };
}

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('AvatarUpload', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('falls back to initials when no image is set, then previews and uploads via mocked ApiClient', async () => {
    const { client, post, put } = makeMockApiClient();
    const signature = makeSignature();
    const uploadedUrl = 'https://res.cloudinary.com/stark-cloud/image/upload/v1/player-1.png';
    const updatedProfile = makeUpdatedProfile(uploadedUrl);

    post.mockResolvedValueOnce(signature);
    put.mockResolvedValueOnce(updatedProfile);

    const cloudUpload = vi.fn(async (_sig, _file, options) => {
      options?.onProgress?.(60);
      return { secure_url: uploadedUrl };
    });
    const cloudUploader: AvatarCloudUploader = { upload: cloudUpload };
    const api = createPlayersApi(client, cloudUploader);
    const onUploaded = vi.fn();

    renderWithQuery(
      <AvatarUpload name="Alex Morgan" image={null} api={api} onUploaded={onUploaded} />,
    );

    // Initials fallback
    expect(screen.getByRole('img', { name: 'Alex Morgan' })).toHaveTextContent('AM');

    // Pick an image file and see preview
    const file = new File([new Uint8Array(1024)], 'avatar.png', { type: 'image/png' });
    const input = screen.getByLabelText('Choose profile photo') as HTMLInputElement;
    await userEvent.upload(input, file);

    expect(screen.getByText('Preview')).toBeInTheDocument();
    expect(screen.getByAltText('Alex Morgan')).toHaveAttribute('src', 'blob:mock-preview-url');
    expect(screen.getByText('avatar.png')).toBeInTheDocument();

    // Confirm upload
    await userEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith(updatedProfile));

    expect(post).toHaveBeenCalledWith('/api/players/me/avatar/signature');
    expect(cloudUpload).toHaveBeenCalledWith(signature, file, expect.objectContaining({
      onProgress: expect.any(Function),
    }));
    expect(put).toHaveBeenCalledWith('/api/players/me/avatar', { url: uploadedUrl });
  });

  it('rejects non-image files without calling the API', () => {
    const { client, post } = makeMockApiClient();
    const api = createPlayersApi(client, { upload: vi.fn() });

    renderWithQuery(<AvatarUpload name="Alex Morgan" image={null} api={api} />);

    const pdf = new File(['hello'], 'notes.pdf', { type: 'application/pdf' });
    const input = screen.getByLabelText('Choose profile photo') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [pdf] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/JPG, PNG, WebP, or GIF/i);
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects images larger than 5MB without calling the API', () => {
    const { client, post } = makeMockApiClient();
    const api = createPlayersApi(client, { upload: vi.fn() });

    renderWithQuery(<AvatarUpload name="Alex Morgan" image={null} api={api} />);

    const bigFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.jpg', {
      type: 'image/jpeg',
    });
    const input = screen.getByLabelText('Choose profile photo') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [bigFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/5MB/i);
    expect(post).not.toHaveBeenCalled();
  });

  it('displays upload errors returned by the signature endpoint', async () => {
    const { client, post } = makeMockApiClient();
    post.mockRejectedValueOnce(new Error('Image storage is temporarily unavailable'));
    const api = createPlayersApi(client, { upload: vi.fn() });

    renderWithQuery(<AvatarUpload name="Alex Morgan" image={null} api={api} />);

    const file = new File([new Uint8Array(512)], 'photo.webp', { type: 'image/webp' });
    const input = screen.getByLabelText('Choose profile photo') as HTMLInputElement;
    await userEvent.upload(input, file);
    await userEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Image storage is temporarily unavailable',
    );
  });
});
