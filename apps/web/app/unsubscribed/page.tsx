import type { Metadata } from 'next';
import { UnsubscribedView } from '@/components/notifications/unsubscribed-view';

export const metadata: Metadata = {
  title: 'Unsubscribed',
};

export default async function UnsubscribedPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <UnsubscribedView invalid={status === 'invalid'} />;
}
