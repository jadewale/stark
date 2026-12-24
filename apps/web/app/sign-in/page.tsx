import { StarkMark } from '@/components/brand/stark-mark';
import { JerseySwatch } from '@/components/games/jersey-swatch';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { safeNext } from '@/lib/safe-next';
import { SignInCard } from './sign-in-card';

export const metadata = { title: 'Sign in · Stark' };

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

export default async function SignInPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <BrandPanel />
      <section className="relative flex flex-col items-center justify-center gap-6 px-4 py-16 sm:px-8">
        <ThemeToggle className="absolute top-4 right-4" />
        <StarkMark className="lg:hidden" />
        <SignInCard next={safeNext(next)} linkFailed={Boolean(error)} />
        <p className="text-sm text-muted-foreground">New here? The same steps create your account.</p>
      </section>
    </main>
  );
}

const SAMPLE_TEAMS = [
  { name: 'Volt', color: '#c8f03c', members: 5 },
  { name: 'Ember', color: '#ff6a3d', members: 7 },
];
const SAMPLE_SQUAD = 7;

function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden border-r bg-secondary/60 lg:flex lg:flex-col lg:justify-between lg:p-12">
      <PitchLines />
      <StarkMark className="relative" />

      <div className="relative max-w-md space-y-4">
        <h1 className="text-4xl font-semibold tracking-tight text-balance xl:text-5xl">
          Turn up. Pick a side. <span className="text-primary">Play.</span>
        </h1>
        <p className="text-lg text-muted-foreground">
          See this week&apos;s 5- and 11-a-side games and take a spot on a team with room.
        </p>
      </div>

      <figure className="relative w-full max-w-sm rounded-xl border bg-card/90 p-5 shadow-lg backdrop-blur" aria-label="Example game">
        <figcaption className="mb-4 flex items-baseline justify-between">
          <span className="font-medium">Thursday floodlights</span>
          <span className="text-xs text-muted-foreground">5-a-side · 19:00–20:00</span>
        </figcaption>
        <ul className="space-y-3">
          {SAMPLE_TEAMS.map((t) => {
            const full = t.members >= SAMPLE_SQUAD;
            return (
              <li key={t.name} className="flex items-center gap-3 text-sm">
                <JerseySwatch color={t.color} />
                <span className="w-14 font-medium">{t.name}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${(t.members / SAMPLE_SQUAD) * 100}%` }}
                  />
                </span>
                <span className="w-16 text-right text-muted-foreground tabular-nums">
                  {full ? 'Full' : `${t.members} / ${SAMPLE_SQUAD}`}
                </span>
              </li>
            );
          })}
        </ul>
      </figure>
    </aside>
  );
}

/** Faint halfway line and centre circle behind the panel. */
function PitchLines() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 600"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full text-primary/15"
    >
      <rect x="24" y="24" width="352" height="552" rx="8" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M24 300h352" stroke="currentColor" strokeWidth="2" />
      <circle cx="200" cy="300" r="64" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="120" y="24" width="160" height="72" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="120" y="504" width="160" height="72" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
