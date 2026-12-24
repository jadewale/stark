'use client';

import {
  ATTRIBUTE_CATEGORIES,
  type AttributeKey,
  type AttributeScore,
  type CategoryScore,
  type PlayerProfile,
  type StarRating as StarValue,
} from '@stark/shared';
import { ChevronRightIcon, Loader2Icon, MessageSquareTextIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { StarRating } from './star-rating';

export interface ProfileAttributeTableProps {
  profile: PlayerProfile;
  /** Attribute currently saving a quick star change or delete. */
  pendingAttributeKey?: AttributeKey | null;
  onQuickRate: (attribute: AttributeScore, stars: StarValue) => void;
  onQuickRemove?: (attribute: AttributeScore) => void;
  onSelectAttribute: (categoryLabel: string, attribute: AttributeScore) => void;
}

function buildOrderedCategories(profile: PlayerProfile): CategoryScore[] {
  const categoryMap = new Map(profile.categories.map((cat) => [cat.key, cat]));

  return ATTRIBUTE_CATEGORIES.map((def) => {
    const existing = categoryMap.get(def.key);
    const attrMap = new Map((existing?.attributes ?? []).map((attr) => [attr.key, attr]));

    const attributes: AttributeScore[] = def.attributes.map((attrDef) => {
      const score = attrMap.get(attrDef.key);
      return (
        score ?? {
          key: attrDef.key,
          label: attrDef.label,
          average: null,
          count: 0,
          myRating: null,
        }
      );
    });

    return {
      key: def.key,
      label: def.label,
      average: existing?.average ?? null,
      attributes,
    };
  });
}

export function ProfileAttributeTable({
  profile,
  pendingAttributeKey = null,
  onQuickRate,
  onQuickRemove,
  onSelectAttribute,
}: ProfileAttributeTableProps) {
  const categories = buildOrderedCategories(profile);

  return (
    <div className="space-y-5">
      {categories.map((category) => (
        <Card
          key={category.key}
          data-category={category.key}
          className="gap-0 overflow-hidden border-border/90 py-0 shadow-sm"
        >
          {/* Category header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-secondary/45 px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold tracking-wide text-foreground uppercase">
              {category.label}
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Category avg</span>
              <StarRating
                value={category.average}
                readOnly
                size="sm"
                ariaLabel={
                  category.average !== null
                    ? `${category.label} average ${category.average.toFixed(1)} out of 5 stars`
                    : `${category.label} not rated yet`
                }
              />
              <span className="min-w-7 text-right font-semibold tabular-nums text-foreground">
                {category.average !== null ? category.average.toFixed(1) : '—'}
              </span>
            </div>
          </div>

          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border/60 text-xs font-medium text-muted-foreground">
                  <th scope="col" className="w-[30%] px-5 py-2.5 font-medium">
                    Attribute
                  </th>
                  <th scope="col" className="w-[24%] px-4 py-2.5 font-medium">
                    Score
                  </th>
                  <th scope="col" className="w-[22%] px-4 py-2.5 font-medium">
                    Your rating
                  </th>
                  <th scope="col" className="w-[24%] px-5 py-2.5 font-medium">
                    Notes / Key Moments
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {category.attributes.map((attr) => {
                  const isBusy = pendingAttributeKey === attr.key;
                  const myStars = attr.myRating?.stars ?? null;
                  const myNote = attr.myRating?.note ?? null;

                  return (
                    <tr
                      key={attr.key}
                      data-attribute={attr.key}
                      onClick={() => onSelectAttribute(category.label, attr)}
                      className="group cursor-pointer transition-colors hover:bg-accent/50"
                    >
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectAttribute(category.label, attr);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-sm text-left font-medium text-foreground outline-none group-hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>{attr.label}</span>
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <StarRating
                            value={attr.average}
                            readOnly
                            size="sm"
                            ariaLabel={
                              attr.average !== null
                                ? `${attr.label} average ${attr.average.toFixed(1)} out of 5 stars from ${attr.count} ${attr.count === 1 ? 'rating' : 'ratings'}`
                                : `${attr.label} not rated yet`
                            }
                          />
                          <span className="font-medium tabular-nums text-foreground">
                            {attr.average !== null ? attr.average.toFixed(1) : '—'}
                          </span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            ({attr.count})
                          </span>
                        </div>
                      </td>

                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <StarRating
                            value={myStars}
                            disabled={isBusy}
                            size="sm"
                            ariaLabel={`Your rating for ${attr.label}`}
                            onChange={(stars) => onQuickRate(attr, stars as StarValue)}
                          />
                          {isBusy ? (
                            <Loader2Icon
                              className="size-3.5 animate-spin text-muted-foreground"
                              aria-label="Saving rating"
                            />
                          ) : (
                            myStars !== null &&
                            onQuickRemove && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Remove your rating for ${attr.label}`}
                                title="Remove your rating"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onQuickRemove(attr);
                                }}
                                className="text-muted-foreground opacity-70 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                              >
                                <Trash2Icon className="size-3" aria-hidden />
                              </Button>
                            )
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'inline-flex min-w-0 items-center gap-1.5 truncate text-xs',
                              myNote ? 'text-foreground' : 'text-muted-foreground',
                            )}
                          >
                            <MessageSquareTextIcon className="size-3.5 shrink-0 opacity-70" aria-hidden />
                            <span className="truncate">
                              {myNote
                                ? myNote
                                : attr.count > 0
                                  ? `View ${attr.count} ${attr.count === 1 ? 'rating' : 'ratings'} / add note`
                                  : 'Add note'}
                            </span>
                          </span>
                          <ChevronRightIcon
                            className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                            aria-hidden
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <ul className="divide-y divide-border/60 md:hidden">
            {category.attributes.map((attr) => {
              const isBusy = pendingAttributeKey === attr.key;
              const myStars = attr.myRating?.stars ?? null;
              const myNote = attr.myRating?.note ?? null;

              return (
                <li
                  key={attr.key}
                  onClick={() => onSelectAttribute(category.label, attr)}
                  className="cursor-pointer space-y-2.5 px-4 py-3.5 transition-colors hover:bg-accent/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAttribute(category.label, attr);
                      }}
                      className="text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {attr.label}
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <StarRating value={attr.average} readOnly size="sm" />
                      <span className="text-xs font-medium tabular-nums text-foreground">
                        {attr.average !== null ? attr.average.toFixed(1) : '—'}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        ({attr.count})
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Your rating</span>
                      <StarRating
                        value={myStars}
                        disabled={isBusy}
                        size="sm"
                        ariaLabel={`Your rating for ${attr.label} (mobile)`}
                        onChange={(stars) => onQuickRate(attr, stars as StarValue)}
                      />
                      {isBusy ? (
                        <Loader2Icon className="size-3.5 animate-spin text-muted-foreground" aria-hidden />
                      ) : (
                        myStars !== null &&
                        onQuickRemove && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Remove your rating for ${attr.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onQuickRemove(attr);
                            }}
                            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2Icon className="size-3" aria-hidden />
                          </Button>
                        )
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAttribute(category.label, attr);
                      }}
                      className="text-xs text-muted-foreground"
                    >
                      <MessageSquareTextIcon className="size-3.5" aria-hidden />
                      {myNote ? 'Edit note' : 'Notes'}
                    </Button>
                  </div>

                  {myNote && (
                    <p className="line-clamp-2 rounded-md bg-secondary/45 px-2.5 py-1.5 text-xs text-foreground/90">
                      {myNote}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
