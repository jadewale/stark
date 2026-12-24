# Working rules for Stark

These apply to every change, by people and by agents. `CLAUDE.md` points here.

## Hard rules (always follow)
1. **Every change goes through a pull request.** Never commit or push to `main`.
2. **All SQL lives in a repository.** Only `*.repository.ts` files query the database. Services, controllers and Inngest functions depend on a repository *interface* injected by token, never on `db` or `drizzle-orm`. CI fails otherwise (`scripts/check-repository-pattern.sh`).
3. **Every external provider sits behind an interface** (email, image storage, realtime, events), so it can be swapped without touching business code.
4. **No secrets in the repo.** It is public. Real values live in gitignored `.env` files and Fly secrets.
5. **One schema file per table** (or a tightly related group, like Better Auth's tables) in `apps/api/src/db/schema/`, re-exported from `schema/index.ts`. Never grow one large schema file. Each file exports its table and its row type.
6. **Prove it works** against the running app before marking a PR ready, and list what you ran under "Checked".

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
- Schema lives in `apps/api/src/db/schema/`: `auth.ts`, `games.ts`, `teams.ts`, `team-members.ts`, and shared columns in `columns.ts`. Add a new file for a new table and export it from `index.ts`.
- Schema changes need a migration generated with `pnpm --filter api db:generate`, applied by Fly's `release_command` on deploy. Coordinate before adding one: parallel migrations collide.
