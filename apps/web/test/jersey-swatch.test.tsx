import {
  JERSEY_COLOR_KEYS,
  JERSEY_COLORS,
  type GameView,
  type JerseyColorOption,
} from '@stark/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameCard } from '@/components/games/game-card';
import { JerseySwatch } from '@/components/games/jersey-swatch';
import { createMetaApi, metaApi, type ApiClient } from '@/lib/api';
import { toJerseyColorPalette, UNKNOWN_JERSEY_COLOR } from '@/lib/contracts';
import { useJerseyColors } from '@/lib/queries';

function makeGameWithAllPaletteTeams(): GameView {
  return {
    id: 'game-palette',
    name: 'Palette Showcase',
    format: 'five_a_side',
    maxSquadSize: 5,
    startsAt: '2026-12-25T19:00:00.000Z',
    endsAt: '2026-12-25T20:00:00.000Z',
    myTeamId: null,
    teams: JERSEY_COLOR_KEYS.map((key) => ({
      id: `team-${key}`,
      name: `Team ${JERSEY_COLORS[key].label}`,
      jerseyColor: key,
      memberCount: 2,
      members: [],
    })),
  };
}

describe('Team jersey swatches', () => {
  it('renders a team swatch for each fixed key in @stark/shared with matching colour and label', () => {
    expect(JERSEY_COLOR_KEYS).toEqual(['red', 'blue', 'green', 'yellow', 'white', 'black']);

    render(
      <GameCard
        game={makeGameWithAllPaletteTeams()}
        pendingTeamId={null}
        leaving={false}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    for (const key of JERSEY_COLOR_KEYS) {
      const { label, hex } = JERSEY_COLORS[key];
      const swatch = screen.getByRole('img', { name: `Team ${label} ${label} jersey` });

      expect(swatch).toBeInTheDocument();
      expect(swatch).toHaveAttribute('data-jersey-color', key);
      expect(swatch).toHaveAttribute('title', `Team ${label} (${label} jersey)`);
      expect(swatch).toHaveStyle({ backgroundColor: hex });
    }
  });

  it('gives the white jersey swatch a visible border in both light and dark mode', () => {
    render(<JerseySwatch jerseyColor="white" teamName="Northside Ivory" />);

    const swatch = screen.getByRole('img', { name: 'Northside Ivory White jersey' });
    expect(swatch).toHaveStyle({ backgroundColor: JERSEY_COLORS.white.hex });
    expect(swatch).toHaveClass('border', 'border-zinc-400', 'dark:border-zinc-500');
  });

  it('fetches the palette from GET /api/meta/jersey-colors through ApiClient and renders it', async () => {
    const serverPalette: JerseyColorOption[] = JERSEY_COLOR_KEYS.map((key) => ({
      key,
      ...JERSEY_COLORS[key],
    }));
    const get = vi.fn().mockResolvedValue(serverPalette);
    const fakeClient: ApiClient = {
      get,
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    };

    const options = await createMetaApi(fakeClient).jerseyColors();
    expect(get).toHaveBeenCalledWith('/api/meta/jersey-colors', { signal: undefined });

    render(
      <GameCard
        game={makeGameWithAllPaletteTeams()}
        pendingTeamId={null}
        leaving={false}
        jerseyPalette={toJerseyColorPalette(options)}
        onJoin={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    for (const option of serverPalette) {
      const swatch = screen.getByRole('img', {
        name: `Team ${option.label} ${option.label} jersey`,
      });
      expect(swatch).toHaveStyle({ backgroundColor: option.hex });
    }
  });

  it('falls back to neutral grey for unknown jersey keys', () => {
    render(<JerseySwatch jerseyColor="purple" teamName="Legacy FC" />);

    const swatch = screen.getByRole('img', {
      name: `Legacy FC ${UNKNOWN_JERSEY_COLOR.label} jersey`,
    });
    expect(swatch).toHaveStyle({ backgroundColor: UNKNOWN_JERSEY_COLOR.hex });
  });

  it('loads the jersey palette through useJerseyColors and TanStack Query', async () => {
    const serverPalette: JerseyColorOption[] = JERSEY_COLOR_KEYS.map((key) => ({
      key,
      ...JERSEY_COLORS[key],
    }));
    const spy = vi.spyOn(metaApi, 'jerseyColors').mockResolvedValueOnce(serverPalette);

    function PaletteProbe() {
      const { data, isFetched } = useJerseyColors();
      const palette = data ? toJerseyColorPalette(data) : JERSEY_COLORS;
      return (
        <div data-fetched={String(isFetched)}>
          <JerseySwatch jerseyColor="white" teamName="Probe Whites" palette={palette} />
        </div>
      );
    }

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    try {
      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <PaletteProbe />
        </QueryClientProvider>,
      );

      const swatch = screen.getByRole('img', { name: 'Probe Whites White jersey' });
      expect(swatch).toHaveStyle({ backgroundColor: JERSEY_COLORS.white.hex });

      await waitFor(() => {
        expect(container.querySelector('[data-fetched="true"]')).toBeInTheDocument();
      });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
      queryClient.clear();
    }
  });
});
