'use client';

import { ATTRIBUTE_CATEGORIES, type PlayerProfile } from '@stark/shared';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { AvatarUpload } from './avatar-upload';
import { PlayerAvatar } from './player-avatar';
import { StarRating } from './star-rating';

export interface ProfileHeroProps {
  profile: PlayerProfile;
  showAvatarUpload: boolean;
  onAvatarUploaded?: (profile: PlayerProfile) => void;
}

export function ProfileHero({
  profile,
  showAvatarUpload,
  onAvatarUploaded,
}: ProfileHeroProps) {
  const categoryMap = new Map(profile.categories.map((c) => [c.key, c]));
  const totalRatings = profile.categories.reduce(
    (sum, cat) => sum + cat.attributes.reduce((attrSum, attr) => attrSum + attr.count, 0),
    0,
  );
  const ratedAttributes = profile.categories.reduce(
    (sum, cat) => sum + cat.attributes.filter((attr) => attr.count > 0).length,
    0,
  );

  return (
    <Card className="gap-5 border-border/90 py-5 shadow-sm sm:py-6">
      <CardContent className="space-y-5 px-5 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            {!profile.isMe && (
              <Link
                href="/games"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeftIcon className="size-3.5" aria-hidden />
                Back to games
              </Link>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {profile.name}
              </h1>
              {profile.isMe && (
                <span className="rounded-full border border-primary/35 bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                  Your profile
                </span>
              )}
            </div>

            {showAvatarUpload ? (
              <AvatarUpload
                name={profile.name}
                image={profile.image}
                onUploaded={onAvatarUploaded}
              />
            ) : (
              <div className="flex items-center gap-3.5">
                <PlayerAvatar name={profile.name} image={profile.image} size="xl" />
                <p className="max-w-sm text-sm text-muted-foreground">
                  Rate any attribute below from 1 to 5 stars, or click a row to read and leave notes.
                </p>
              </div>
            )}
          </div>

          {/* Overall score block */}
          <div className="flex shrink-0 flex-col justify-between gap-2 rounded-xl border border-border/80 bg-secondary/40 px-5 py-4 sm:min-w-48 sm:items-end">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Overall rating
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tabular-nums text-foreground">
                {profile.overall !== null ? profile.overall.toFixed(1) : '—'}
              </span>
              <span className="text-sm text-muted-foreground">/ 5</span>
            </div>
            <StarRating
              value={profile.overall}
              readOnly
              size="md"
              ariaLabel={
                profile.overall !== null
                  ? `Overall rating ${profile.overall.toFixed(1)} out of 5 stars`
                  : 'No overall rating yet'
              }
            />
            <span className="text-xs text-muted-foreground">
              {totalRatings > 0
                ? `${totalRatings} ${totalRatings === 1 ? 'rating' : 'ratings'} across ${ratedAttributes} ${ratedAttributes === 1 ? 'attribute' : 'attributes'}`
                : 'No ratings yet'}
            </span>
          </div>
        </div>

        {/* Category averages at a glance */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {ATTRIBUTE_CATEGORIES.map((def) => {
            const cat = categoryMap.get(def.key);
            const avg = cat?.average ?? null;
            return (
              <div
                key={def.key}
                className="flex flex-col gap-1 rounded-lg border border-border/70 bg-background/55 px-3 py-2.5"
              >
                <span className="truncate text-xs font-medium text-muted-foreground">
                  {def.label}
                </span>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-base font-semibold tabular-nums text-foreground">
                    {avg !== null ? avg.toFixed(1) : '—'}
                  </span>
                  <StarRating
                    value={avg}
                    readOnly
                    size="sm"
                    ariaLabel={
                      avg !== null
                        ? `${def.label} ${avg.toFixed(1)} out of 5 stars`
                        : `${def.label} unrated`
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
