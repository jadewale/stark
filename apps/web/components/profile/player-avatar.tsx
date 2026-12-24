'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

export type PlayerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<PlayerAvatarSize, string> = {
  xs: 'size-6 text-[10px]',
  sm: 'size-7 text-xs',
  md: 'size-9 text-xs',
  lg: 'size-14 text-base',
  xl: 'size-20 text-xl',
};

export function getPlayerInitials(name?: string | null, email?: string | null): string {
  const source = (name ?? '').trim() || (email ?? '').trim();
  if (!source) return 'P';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export interface PlayerAvatarProps {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  size?: PlayerAvatarSize;
  className?: string;
}

export function PlayerAvatar({
  name,
  email,
  image,
  size = 'md',
  className,
}: PlayerAvatarProps) {
  // Track which URL failed so swapping to a newly uploaded image clears the fallback automatically.
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const displayName = name?.trim() || email?.trim() || 'Player';
  const trimmedImage = image?.trim() || null;
  const showImage = Boolean(trimmedImage) && failedImageUrl !== trimmedImage;

  if (showImage && trimmedImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- external OAuth / Cloudinary / preview blob URL
      <img
        src={trimmedImage}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailedImageUrl(trimmedImage)}
        className={cn(
          'shrink-0 rounded-full border border-border/70 bg-secondary object-cover',
          SIZE_CLASSES[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={displayName}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/15 font-semibold text-primary select-none',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {getPlayerInitials(name, email)}
    </span>
  );
}
