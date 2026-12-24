/** Throws unless `url` names a database ending in _test, so tests can never write to the shared one. */
export function assertTestDatabase(url: string | undefined): void {
  if (!url) throw new Error('DATABASE_URL is not set. Copy apps/api/.env.test or export a URL to stark_test.');
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run: database "${name}" does not end in _test. Point DATABASE_URL at stark_test.`);
  }
}
