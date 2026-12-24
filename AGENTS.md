# Working rules for Stark

These apply to every change, by people and by agents. `CLAUDE.md` points here.

## Hard rules (always follow)
1. **Every change goes through a pull request.** Never commit or push to `main`.
2. **All SQL lives in a repository.** Only `*.repository.ts` files query the database. Services, controllers and Inngest functions depend on a repository *interface* injected by token, never on `db` or `drizzle-orm`. CI fails otherwise (`scripts/check-repository-pattern.sh`).
3. **Every external provider sits behind an interface** (email, image storage, realtime, events), so it can be swapped without touching business code.
4. **No secrets in the repo.** It is public. Real values live in gitignored `.env` files and Fly secrets.
5. **One schema file per table** (or a tightly related group, like Better Auth's tables) in `apps/api/src/db/schema/`, re-exported from `schema/index.ts`. Never grow one large schema file. Each file exports its table and its row type.
6. **Prove it works** against the running app before marking a PR ready, and list what you ran under "Checked".
7. **Every PR adds or updates tests for what it changes.** Services and guards get unit tests with fake repositories or providers. Repositories get integration tests against `stark_test`. Endpoints get e2e tests. See [Testing](#testing).

## Workflow
- **Every change goes through a pull request.** `main` is protected; never push to it.
- Small, readable commits. PR description sections: **Why / What / Checked**. "Checked" lists what you ran against the real app, not only "it compiles".
- `pnpm build`, `pnpm typecheck` and `pnpm test` must pass. CI runs them, plus the integration and e2e suites, on every PR.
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

## Web data access
- **Typed API client only (`apps/web/lib/api/`).** All API HTTP calls go through an `ApiClient` implementation (`FetchApiClient` by default), calling same-origin `/api/...` with `credentials: 'include'`, parsing JSON, and throwing `ApiError { status, message, body }` on non-2xx responses. Response types come from `@stark/shared`. **Components never call `fetch` directly.**
- **TanStack Query hooks (`apps/web/lib/queries/`).** Server state is read and mutated through hooks (`useGames`, `useJoinTeam`, `useLeaveGame`, etc.) using keys centralized in one `queryKeys` object (`apps/web/lib/queries/keys.ts`). `QueryProvider` in the root layout sets defaults (`staleTime` ~30s, no retry on 4xx) and mounts Devtools in development only.
- **Forms submit through `mutateAsync`.** Build forms with the UI kit (`useZodForm`, typed fields, `SubmitButton`) and submit via a mutation's `mutateAsync`. Map `ApiError` responses with field errors onto `form.setError` (`handleFormApiError`), and surface general errors (such as 409 `"Game not available"`) with a toast.
- **Realtime + Query.** The socket hook (`apps/web/lib/use-realtime.ts`, behind the `RealtimeTransport` interface) reacts to server events by invalidating the relevant query key (e.g. `['games']`), showing a toast, and clearing pending UI state for the matching `requestId`.
- **Auth stays on Better Auth.** Sign-in (`signIn.social`, `signIn.magicLink`), `useSession`, and `signOut` use `apps/web/lib/auth-client.ts` directly rather than wrapping them in Query.

## Testing
Vitest everywhere. API tests live in `apps/api/test/`, outside `src/`, so they never ship in `dist`.

| Suite | Command | Needs | Put here |
|---|---|---|---|
| Unit | `pnpm test` (all packages) or `pnpm --filter api test:unit` | nothing | services, guards, pure logic, with fakes from `test/helpers/` |
| Integration | `pnpm test:integration` | `stark_test` | `*.repository.ts` and database rules |
| E2E | `pnpm test:e2e` | `stark_test` | endpoints over HTTP via `createTestApp()` and supertest |
| Web | `pnpm --filter web test` (also in `pnpm test`) | nothing | components with Testing Library in jsdom, in `apps/web/test/` |

- **Test database.** Integration and e2e read `apps/api/.env.test` (gitignored; ask for a copy, never commit it), or a `DATABASE_URL` you export, which wins. CI uses the `TEST_DATABASE_URL` secret and runs `node apps/api/dist/migrate.js` first.
- **The `_test` guard.** `test/setup/test-db-env.ts` refuses to run unless the database name ends in `_test`, so tests can never write to the shared `stark` database.
- **Clean up.** Wrap repository and rule tests in `withRollback()` (`test/helpers/db.ts`). Code that opens its own transaction (like `DrizzleGamesRepository`) can't join one, so delete what you created in `afterEach`. Tests must pass when run twice.
- **Game slots.** `games_two_hours_apart` applies to the whole table, so start games at `freeSlot()` (`test/helpers/factories.ts`) and offset from it with `hoursAfter()`.
- **Fakes.** Implement the repository or provider interface in memory (see `FakeHealthRepository`) and pass it to the class under test. Unit tests get placeholder env vars and an unreachable `DATABASE_URL`, so an accidental query fails.
- **Factories.** `insertUser`, `insertGame`, `insertTeam`, `insertMember` and `insertGameWithTeams` insert rows with defaults. Test code may use `db` directly; the repository rule covers `src/` only.
