import type { Metadata } from 'next';
import { GamesPageClient } from '@/components/games/games-page-client';

export const metadata: Metadata = {
  title: 'Games',
};

export default function GamesPage() {
  return <GamesPageClient />;
}
