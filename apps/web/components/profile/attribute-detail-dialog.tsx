'use client';

import {
  RATING_NOTE_MAX_LENGTH,
  STAR_MAX,
  STAR_MIN,
  type AttributeKey,
  type AttributeScore,
  type StarRating as StarValue,
} from '@stark/shared';
import { AlertCircleIcon, Loader2Icon, MessageSquareTextIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Form, StarRatingField, SubmitButton, TextareaField, useZodForm } from '@/components/form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { handleFormApiError, isApiError } from '@/lib/api';
import {
  useAttributeRatings,
  useDeleteOwnNote,
  useDeleteRating,
  useRateAttribute,
} from '@/lib/queries';
import { PlayerAvatar } from './player-avatar';
import { StarRating } from './star-rating';

const ratingFormSchema = z.object({
  stars: z
    .number({ error: `Pick between ${STAR_MIN} and ${STAR_MAX} stars` })
    .int()
    .min(STAR_MIN, `Pick at least ${STAR_MIN} star`)
    .max(STAR_MAX, `Maximum is ${STAR_MAX} stars`),
  note: z
    .string()
    .trim()
    .max(RATING_NOTE_MAX_LENGTH, `Keep notes under ${RATING_NOTE_MAX_LENGTH} characters`)
    .optional(),
});

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateFormatter.format(date);
}

export interface SelectedAttributeContext {
  categoryLabel: string;
  attribute: AttributeScore;
}

export interface AttributeDetailDialogProps {
  playerId: string;
  playerName: string;
  isMe: boolean;
  selected: SelectedAttributeContext | null;
  onOpenChange: (open: boolean) => void;
  onUnauthorized?: () => void;
}

export function AttributeDetailDialog({
  playerId,
  playerName,
  isMe,
  selected,
  onOpenChange,
  onUnauthorized,
}: AttributeDetailDialogProps) {
  const attributeKey: AttributeKey | null = selected?.attribute.key ?? null;
  const myRating = selected?.attribute.myRating ?? null;

  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const ratingsQuery = useAttributeRatings(playerId, attributeKey, {
    enabled: Boolean(selected),
  });
  const rateMutation = useRateAttribute(playerId);
  const deleteRatingMutation = useDeleteRating(playerId);
  const deleteNoteMutation = useDeleteOwnNote(playerId, attributeKey);

  const form = useZodForm(ratingFormSchema, {
    defaultValues: {
      stars: myRating?.stars ?? (0 as unknown as number),
      note: myRating?.note ?? '',
    },
  });

  useEffect(() => {
    if (!selected) return;
    form.reset({
      stars: selected.attribute.myRating?.stars ?? (0 as unknown as number),
      note: selected.attribute.myRating?.note ?? '',
    });
  }, [selected?.attribute.key, selected?.attribute.myRating?.stars, selected?.attribute.myRating?.note, form, selected]);

  useEffect(() => {
    if (isApiError(ratingsQuery.error) && ratingsQuery.error.status === 401) {
      onUnauthorized?.();
    }
  }, [ratingsQuery.error, onUnauthorized]);

  async function handleSubmit(values: z.output<typeof ratingFormSchema>) {
    if (!selected) return;
    try {
      await rateMutation.mutateAsync({
        attributeKey: selected.attribute.key,
        stars: values.stars as StarValue,
        note: values.note && values.note.length > 0 ? values.note : null,
      });
      toast.success(`Saved ${selected.attribute.label} rating`);
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      handleFormApiError(err, form.setError, 'Could not save rating.');
    }
  }

  async function handleRemoveRating() {
    if (!selected) return;
    try {
      await deleteRatingMutation.mutateAsync(selected.attribute.key);
      form.reset({ stars: 0 as unknown as number, note: '' });
      toast.success(`Removed your ${selected.attribute.label} rating`);
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not remove rating.');
    }
  }

  async function handleDeleteNote(ratingId: string) {
    setDeletingNoteId(ratingId);
    try {
      await deleteNoteMutation.mutateAsync(ratingId);
      toast.success('Note deleted');
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not delete note.');
    } finally {
      setDeletingNoteId(null);
    }
  }

  const ratings = ratingsQuery.data ?? [];
  const average = selected?.attribute.average ?? null;
  const count = selected?.attribute.count ?? 0;

  return (
    <Dialog open={Boolean(selected)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {selected && (
          <>
            <DialogHeader className="pr-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                  {selected.categoryLabel}
                </span>
              </div>
              <DialogTitle className="text-xl tracking-tight">
                {selected.attribute.label}
              </DialogTitle>
              <DialogDescription asChild>
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-sm text-muted-foreground">
                  <StarRating value={average} readOnly size="sm" />
                  <span className="font-medium tabular-nums text-foreground">
                    {average !== null ? average.toFixed(1) : '—'}
                  </span>
                  <span>
                    ({count} {count === 1 ? 'rating' : 'ratings'}) for {playerName}
                  </span>
                </div>
              </DialogDescription>
            </DialogHeader>

            <section aria-label="Your rating" className="rounded-lg border border-border/80 bg-card/60 p-4">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                  <StarRatingField
                    control={form.control}
                    name="stars"
                    label={isMe ? 'Your self-rating' : 'Your rating'}
                    min={STAR_MIN}
                    max={STAR_MAX}
                    size="lg"
                  />

                  <TextareaField
                    control={form.control}
                    name="note"
                    label="Notes / Key Moments"
                    placeholder="Optional note or memorable match moment…"
                    rows={3}
                    maxLength={RATING_NOTE_MAX_LENGTH}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {myRating ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={deleteRatingMutation.isPending || rateMutation.isPending}
                        onClick={() => void handleRemoveRating()}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        {deleteRatingMutation.isPending ? (
                          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                        ) : (
                          <Trash2Icon className="size-3.5" aria-hidden />
                        )}
                        Remove rating
                      </Button>
                    ) : (
                      <span />
                    )}

                    <SubmitButton size="sm" pendingLabel="Saving…">
                      {myRating ? 'Update rating' : 'Save rating'}
                    </SubmitButton>
                  </div>
                </form>
              </Form>
            </section>

            <Separator />

            <section aria-label="Everyone's ratings and notes" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Ratings &amp; notes ({ratings.length})
                </h3>
              </div>

              {ratingsQuery.isPending ? (
                <div className="space-y-2.5" aria-label="Loading ratings">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="h-16 animate-pulse rounded-lg border border-border/60 bg-muted/40"
                    />
                  ))}
                </div>
              ) : ratingsQuery.isError ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-destructive/35 p-4 text-center">
                  <AlertCircleIcon className="size-4 text-destructive" aria-hidden />
                  <p className="text-sm text-muted-foreground">
                    {ratingsQuery.error.message || 'Could not load ratings.'}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void ratingsQuery.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : ratings.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border/80 py-6 text-center">
                  <MessageSquareTextIcon className="size-5 text-muted-foreground" aria-hidden />
                  <p className="text-sm text-muted-foreground">
                    No one has rated this attribute yet. Be the first above.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {ratings.map((item) => {
                    const isDeletingThisNote = deletingNoteId === item.id;
                    return (
                      <li
                        key={item.id}
                        className="rounded-lg border border-border/80 bg-card/50 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            href={`/players/${encodeURIComponent(item.raterId)}`}
                            onClick={() => onOpenChange(false)}
                            className="inline-flex min-w-0 items-center gap-2 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <PlayerAvatar
                              name={item.raterName}
                              image={item.raterImage}
                              size="sm"
                            />
                            <span className="truncate text-sm font-medium text-foreground">
                              {item.raterName}
                            </span>
                          </Link>

                          <div className="flex items-center gap-2">
                            <StarRating value={item.stars} readOnly size="sm" />
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {formatUpdatedAt(item.updatedAt)}
                            </span>
                          </div>
                        </div>

                        {item.note && (
                          <div className="mt-2.5 flex items-start justify-between gap-3 rounded-md bg-secondary/45 px-3 py-2">
                            <p className="text-sm whitespace-pre-wrap break-words text-foreground/95">
                              {item.note}
                            </p>

                            {isMe && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                disabled={isDeletingThisNote}
                                aria-label={`Delete note from ${item.raterName}`}
                                onClick={() => void handleDeleteNote(item.id)}
                                className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                {isDeletingThisNote ? (
                                  <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                                ) : (
                                  <Trash2Icon className="size-3.5" aria-hidden />
                                )}
                                <span className="sr-only sm:not-sr-only">Delete note</span>
                              </Button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
