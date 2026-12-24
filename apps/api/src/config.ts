// Every env var the API reads, parsed once at boot. Missing keys fail fast with a named list.
const missing: string[] = [];
function req(name: string): string {
  const v = process.env[name];
  if (!v) missing.push(name);
  return v ?? '';
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  isProd: process.env.NODE_ENV === 'production',
  /** Public web origin. The browser only talks to it; Next proxies /api/* here. */
  webUrl: req('WEB_URL'),
  databaseUrl: req('DATABASE_URL'),
  authSecret: req('BETTER_AUTH_SECRET'),
  /** Sent as the x-admin-key header from Swagger to call admin endpoints. */
  adminApiKey: req('ADMIN_API_KEY'),
  google: { clientId: req('GOOGLE_CLIENT_ID'), clientSecret: req('GOOGLE_CLIENT_SECRET') },
  /** IANA zone for the digest schedule and the times printed in emails. */
  timeZone: process.env.APP_TIME_ZONE ?? 'UTC',
  resend: { apiKey: req('RESEND_API_KEY'), from: process.env.EMAIL_FROM ?? 'Stark <onboarding@resend.dev>' },
  /** Avatars upload straight from the browser into `${folder}/avatars`. */
  cloudinary: {
    cloudName: req('CLOUDINARY_CLOUD_NAME'),
    apiKey: req('CLOUDINARY_API_KEY'),
    apiSecret: req('CLOUDINARY_API_SECRET'),
    folder: req('CLOUDINARY_FOLDER'),
  },
  /**
   * Optional so the app boots without them; the Team of the Week job fails clearly when the key is missing.
   * The default model is OpenAI's recommended flagship with Structured Outputs.
   */
  openai: { apiKey: process.env.OPENAI_API_KEY || undefined, model: process.env.OPENAI_MODEL || 'gpt-6.3-astra' },
};

if (missing.length) {
  console.error(`Missing env vars: ${missing.join(', ')}`);
  process.exit(1);
}
