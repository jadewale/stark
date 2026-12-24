'use client';

import type { PlayerProfile } from '@stark/shared';
import { AlertCircleIcon, CameraIcon, Loader2Icon, UploadIcon, XIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MAX_AVATAR_BYTES, playersApi, validateAvatarFile, type PlayersApi } from '@/lib/api';
import { useUploadAvatar } from '@/lib/queries';
import { PlayerAvatar } from './player-avatar';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface AvatarUploadProps {
  name: string;
  image: string | null;
  /** Optional API instance override (used in tests to inject a mocked ApiClient). */
  api?: PlayersApi;
  onUploaded?: (profile: PlayerProfile) => void;
}

export function AvatarUpload({ name, image, api = playersApi, onUploaded }: AvatarUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);

  const uploadMutation = useUploadAvatar(api);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  function clearSelection() {
    setSelectedFile(null);
    setValidationError(null);
    setProgress(0);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    uploadMutation.reset();
    setProgress(0);

    if (!file) {
      setSelectedFile(null);
      setValidationError(null);
      return;
    }

    const error = validateAvatarFile(file, MAX_AVATAR_BYTES);
    if (error) {
      setSelectedFile(null);
      setValidationError(error);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      return;
    }

    setValidationError(null);
    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setValidationError(null);
    setProgress(5);

    try {
      const updated = await uploadMutation.mutateAsync({
        file: selectedFile,
        onProgress: (pct) => setProgress(pct),
      });
      setProgress(100);
      toast.success('Profile photo updated');
      clearSelection();
      onUploaded?.(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not upload photo.';
      setValidationError(message);
      toast.error(message);
    }
  }

  const isUploading = uploadMutation.isPending;
  const displayedImage = previewUrl ?? image;

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="relative">
        <PlayerAvatar name={name} image={displayedImage} size="xl" />
        {previewUrl && !isUploading && (
          <span className="absolute -right-1 -bottom-1 rounded-full border border-background bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-xs">
            Preview
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
          disabled={isUploading}
          onChange={handleFileChange}
          aria-label="Choose profile photo"
          className="sr-only"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            <CameraIcon className="size-3.5" aria-hidden />
            {selectedFile ? 'Choose another' : image ? 'Change photo' : 'Upload photo'}
          </Button>

          {selectedFile && (
            <>
              <Button
                type="button"
                size="sm"
                disabled={isUploading}
                aria-busy={isUploading}
                onClick={() => void handleUpload()}
              >
                {isUploading ? (
                  <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <UploadIcon className="size-3.5" aria-hidden />
                )}
                {isUploading ? 'Uploading…' : 'Save photo'}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isUploading}
                onClick={clearSelection}
              >
                <XIcon className="size-3.5" aria-hidden />
                Cancel
              </Button>
            </>
          )}
        </div>

        {selectedFile && !isUploading && (
          <p className="truncate text-xs text-muted-foreground">
            Selected: <span className="font-medium text-foreground">{selectedFile.name}</span> (
            {formatBytes(selectedFile.size)})
          </p>
        )}

        {!selectedFile && !isUploading && !validationError && (
          <p className="text-xs text-muted-foreground">JPG, PNG, WebP, or GIF. Max 5MB.</p>
        )}

        {isUploading && (
          <div className="max-w-xs space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{progress < 100 ? 'Uploading photo…' : 'Saving to profile…'}</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Avatar upload progress"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {validationError && (
          <p role="alert" className="inline-flex items-start gap-1.5 text-xs text-destructive">
            <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{validationError}</span>
          </p>
        )}
      </div>
    </div>
  );
}
