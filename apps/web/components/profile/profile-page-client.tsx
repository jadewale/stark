'use client';

import type { AttributeKey, AttributeScore, StarRating as StarValue } from '@stark/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircleIcon, Loader2Icon, UserX2Icon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { GamesHeader } from '@/components/games/games-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isApiError } from '@/lib/api';
import { signOut, useSession } from '@/lib/auth-client';
import { buildSignInUrl } from '@/lib/navigation';
import {
  useDeleteRating,
  useMyProfile,
  usePlayerProfile,
  useRateAttribute,
} from '@/lib/queries';
import { AttributeDetailDialog, type SelectedAttributeContext } from './attribute-detail-dialog';
import { ProfileAttributeTable } from './profile-attribute-table';
import { ProfileHero } from './profile-hero';

function ProfileSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading player profile">
      <Card className="py-6">
        <div className="space-y-5 px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="size-20 animate-pulse rounded-full bg-muted" />
              <div className="space-y-2">
                <div className="h-6 w-44 animate-pulse rounded bg-muted" />
                <div className="h-4 w-56 animate-pulse rounded bg-muted/70" />
              </div>
            </div>
            <div className="h-28 w-44 animate-pulse rounded-xl bg-muted/60" />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="h-14 animate-pulse rounded-lg bg-muted/50" />
            ))}
          </div>
        </div>
      </Card>
      <Card className="py-5">
        <div className="space-y-3 px-6">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-11 animate-pulse rounded bg-muted/45" />
          ))}
        </div>
      </Card>
    </div>
  );
}

export type ProfilePageClientProps =
  | { mode: 'me'; playerId?: never }
  | { mode: 'player'; playerId: string };

export function ProfilePageClient(props: ProfilePageClientProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();

  const [signingOut, setSigningOut] = useState(false);
  const [pendingAttributeKey, setPendingAttributeKey] = useState<AttributeKey | null>(null);
  const [selectedKey, setSelectedKey] = useState<{
    categoryLabel: string;
    attributeKey: AttributeKey;
  } | null>(null);

  const currentPath = props.mode === 'me' ? '/profile' : `/players/${encodeURIComponent(props.playerId)}`;

  const redirectToSignIn = useCallback(() => {
    router.replace(buildSignInUrl(currentPath));
  }, [router, currentPath]);

  useEffect(() => {
    if (!sessionPending && !session) {
      redirectToSignIn();
    }
  }, [sessionPending, session, redirectToSignIn]);

  const myProfileQuery = useMyProfile({
    enabled: props.mode === 'me' && Boolean(session),
  });
  const otherProfileQuery = usePlayerProfile(props.mode === 'player' ? props.playerId : '', {
    enabled: props.mode === 'player' && Boolean(session),
  });

  const profileQuery = props.mode === 'me' ? myProfileQuery : otherProfileQuery;
  const profile = profileQuery.data ?? null;
  const targetPlayerId = profile?.id ?? (props.mode === 'player' ? props.playerId : '');

  const rateMutation = useRateAttribute(targetPlayerId);
  const deleteRatingMutation = useDeleteRating(targetPlayerId);

  useEffect(() => {
    if (isApiError(profileQuery.error) && profileQuery.error.status === 401) {
      redirectToSignIn();
    }
  }, [profileQuery.error, redirectToSignIn]);

  // Keep the open dialog synchronized with the latest query data after ratings/notes change.
  const selectedContext: SelectedAttributeContext | null = useMemo(() => {
    if (!selectedKey || !profile) return null;
    for (const category of profile.categories) {
      const match = category.attributes.find((attr) => attr.key === selectedKey.attributeKey);
      if (match) {
        return { categoryLabel: category.label, attribute: match };
      }
    }
    return {
      categoryLabel: selectedKey.categoryLabel,
      attribute: {
        key: selectedKey.attributeKey,
        label: selectedKey.attributeKey,
        average: null,
        count: 0,
        myRating: null,
      },
    };
  }, [selectedKey, profile]);

  async function handleQuickRate(attribute: AttributeScore, stars: StarValue) {
    if (!targetPlayerId) return;
    setPendingAttributeKey(attribute.key);
    try {
      await rateMutation.mutateAsync({
        attributeKey: attribute.key,
        stars,
        // Keep an existing note when the viewer only changes stars on the table.
        note: attribute.myRating?.note ?? null,
      });
      toast.success(`Rated ${attribute.label}: ${stars} ${stars === 1 ? 'star' : 'stars'}`);
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        redirectToSignIn();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not save rating.');
    } finally {
      setPendingAttributeKey(null);
    }
  }

  async function handleQuickRemove(attribute: AttributeScore) {
    if (!targetPlayerId) return;
    setPendingAttributeKey(attribute.key);
    try {
      await deleteRatingMutation.mutateAsync(attribute.key);
      toast.success(`Removed your ${attribute.label} rating`);
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        redirectToSignIn();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not remove rating.');
    } finally {
      setPendingAttributeKey(null);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      queryClient.clear();
      router.replace('/sign-in');
    } catch {
      toast.error('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  if (sessionPending || !session) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6">
        <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" aria-hidden />
          <span>{sessionPending ? 'Checking your session…' : 'Redirecting to sign in…'}</span>
        </div>
      </div>
    );
  }

  const headerUser = {
    ...session.user,
    image: profile?.isMe ? profile.image : session.user.image,
  };

  const isNotFound = isApiError(profileQuery.error) && profileQuery.error.status === 404;

  return (
    <div className="min-h-dvh bg-background">
      <GamesHeader user={headerUser} onSignOut={handleSignOut} signingOut={signingOut} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {profileQuery.isPending ? (
          <ProfileSkeleton />
        ) : isNotFound ? (
          <Card className="py-12">
            <CardContent className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
                <UserX2Icon className="size-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <h1 className="text-lg font-semibold text-foreground">Player not found</h1>
                <p className="max-w-md text-sm text-muted-foreground">
                  We couldn&apos;t find a profile for this player.
                </p>
              </div>
              <Button asChild variant="outline">
                <Link href="/games">Back to games</Link>
              </Button>
            </CardContent>
          </Card>
        ) : profileQuery.isError || !profile ? (
          <Card className="border-destructive/35 py-10">
            <CardContent className="flex flex-col items-center gap-4 text-center">
              <div className="inline-flex size-11 items-center justify-center rounded-full bg-destructive/15 text-destructive">
                <AlertCircleIcon className="size-5" aria-hidden />
              </div>
              <div className="space-y-1">
                <h1 className="text-base font-semibold text-foreground">
                  Couldn&apos;t load player profile
                </h1>
                <p className="max-w-md text-sm text-muted-foreground">
                  {profileQuery.error?.message || 'Something went wrong while loading this profile.'}
                </p>
              </div>
              <Button type="button" onClick={() => void profileQuery.refetch()}>
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <ProfileHero
              profile={profile}
              showAvatarUpload={props.mode === 'me' || profile.isMe}
            />

            <section aria-label="Player attributes" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  Attribute ratings
                </h2>
                <p className="text-xs text-muted-foreground">
                  Click stars to rate quickly, or select any row to add a note and view everyone&apos;s ratings.
                </p>
              </div>

              <ProfileAttributeTable
                profile={profile}
                pendingAttributeKey={pendingAttributeKey}
                onQuickRate={(attr, stars) => void handleQuickRate(attr, stars)}
                onQuickRemove={(attr) => void handleQuickRemove(attr)}
                onSelectAttribute={(categoryLabel, attr) =>
                  setSelectedKey({ categoryLabel, attributeKey: attr.key })
                }
              />
            </section>

            <AttributeDetailDialog
              playerId={profile.id}
              playerName={profile.name}
              isMe={profile.isMe}
              selected={selectedContext}
              onOpenChange={(open) => {
                if (!open) setSelectedKey(null);
              }}
              onUnauthorized={redirectToSignIn}
            />
          </div>
        )}
      </main>
    </div>
  );
}
