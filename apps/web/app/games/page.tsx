import { AppHeader } from '@/components/games/app-header';
import { GamesList } from './games-list';

export const metadata = { title: 'Games · Stark' };

export default function GamesPage() {
  return (
    <div className="min-h-dvh">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Upcoming games</h1>
          <p className="text-muted-foreground">Pick a side with space. One team per game.</p>
        </div>
        <GamesList />
      </main>
    </div>
  );
}
