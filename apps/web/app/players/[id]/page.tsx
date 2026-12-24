import type { Metadata } from 'next';
import { ProfilePageClient } from '@/components/profile/profile-page-client';

export const metadata: Metadata = {
  title: 'Player Profile',
};

export default async function PlayerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProfilePageClient mode="player" playerId={decodeURIComponent(id)} />;
}
