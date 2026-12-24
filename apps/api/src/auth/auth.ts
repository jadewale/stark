import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { config } from '../config';
import { db, schema } from '../db';
import { emailSender } from '../email';
import { onUserCreated } from './user-created';

export const auth = betterAuth({
  // The browser reaches auth through the web origin (Next proxies /api/*), so cookies are first-party.
  baseURL: config.webUrl,
  basePath: '/api/auth',
  secret: config.authSecret,
  trustedOrigins: [config.webUrl],
  // UUID primary keys, like every other table (see db/schema/columns.ts).
  advanced: { database: { generateId: 'uuid' } },
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  socialProviders: {
    google: { clientId: config.google.clientId, clientSecret: config.google.clientSecret, prompt: 'select_account' },
  },
  plugins: [
    // "Continue with email": a one-time sign-in link. The same step creates the account for new users.
    magicLink({
      async sendMagicLink({ email, url }) {
        await emailSender.send({
          to: email,
          subject: 'Your Stark sign-in link',
          html: `<p>Click to sign in to Stark:</p><p><a href="${url}">Sign in</a></p><p>The link expires in 5 minutes. If you did not ask for it, ignore this email.</p>`,
        });
      },
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        after: (u) => onUserCreated(u),
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
