import { ATTRIBUTE_CATEGORIES, type PlayerProfile } from '@stark/shared';
import type { AttributeStats, Player } from './players.repository';

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round = (x: number | null) => (x === null ? null : Math.round(x * 100) / 100);

/**
 * Lays the per-attribute averages out in ATTRIBUTE_CATEGORIES order. A category's score is the mean of its
 * rated attribute averages, and overall is the mean of every rated attribute average. Unrated ones are skipped.
 */
export function buildProfile(player: Player, viewerId: string, stats: AttributeStats[]): PlayerProfile {
  const byKey = new Map(stats.map((s) => [s.attributeKey, s]));
  const rated: number[] = [];
  const categories = ATTRIBUTE_CATEGORIES.map((category) => {
    const attributes = category.attributes.map(({ key, label }) => {
      const s = byKey.get(key);
      return { key, label, average: s?.average ?? null, count: s?.count ?? 0, myRating: s?.mine ?? null };
    });
    const averages = attributes.flatMap((a) => (a.average === null ? [] : [a.average]));
    rated.push(...averages);
    return {
      key: category.key,
      label: category.label,
      average: round(mean(averages)),
      attributes: attributes.map((a) => ({ ...a, average: round(a.average) })),
    };
  });
  return { ...player, overall: round(mean(rated)), isMe: player.id === viewerId, categories };
}
