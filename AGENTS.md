# Working rules for Stark

These apply to every change, by people and by agents. `CLAUDE.md` points here.

## Workflow
- **Every change goes through a pull request.** `main` is protected; never push to it.
- Small, readable commits. PR description sections: **Why / What / Checked**. "Checked" lists what you ran against the real app, not only "it compiles".
- `pnpm build` and `pnpm typecheck` must pass. CI runs both on every PR.
- This repo is **public**. Never commit secrets, `.env` files, or personal emails. Real values live in gitignored `.env` files and in Fly secrets. `.env.example` lists the names.

## Code structure (API)
- **Repository pattern for all SQL.** Drizzle queries live only in `*.repository.ts` classes. Each repository implements an interface (e.g. `GamesRepository`), and services receive it through a Nest injection token. No service, controller or Inngest function imports `db` or `drizzle-orm` directly. **CI enforces this** with `scripts/check-repository-pattern.sh`. The only exceptions are `src/db/` itself, `src/migrate.ts`, and Better Auth's adapter in `src/auth/auth.ts`.
- **Interfaces for every external provider**, so it can be replaced without touching business code:
  - email: `EmailSender` (implemented by `ResendEmailSender`)
  - images: `ImageStorage` (implemented by `CloudinaryImageStorage`, when added)
  - events: send through the typed `sendEvent` in `src/inngest/client.ts`
- Business rules live in services. Controllers only map HTTP to services. Database constraints are the final guard (e.g. `games_two_hours_apart`), and services translate their errors into clear HTTP responses.
- Shared contracts (event names and payloads, game rules, API response types) live in `packages/shared`.

## Database
- Schema changes need a migration generated with `pnpm --filter api db:generate`, applied by Fly's `release_command` on deploy. Coordinate before adding one: parallel migrations collide.
