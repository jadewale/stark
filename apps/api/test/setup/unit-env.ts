// Unit tests never touch a database or a provider. config.ts exits on missing env vars, so every
// required one gets a placeholder. DATABASE_URL points nowhere, so an accidental query fails loudly.
import 'reflect-metadata';

Object.assign(process.env, {
  WEB_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgres://unit:unit@127.0.0.1:1/no_database_in_unit_tests',
  BETTER_AUTH_SECRET: 'unit-test-secret-unit-test-secret',
  ADMIN_API_KEY: 'unit-test-admin-key',
  GOOGLE_CLIENT_ID: 'unit',
  GOOGLE_CLIENT_SECRET: 'unit',
  RESEND_API_KEY: 're_unit',
  CLOUDINARY_CLOUD_NAME: 'unit-cloud',
  CLOUDINARY_API_KEY: 'unit-key',
  CLOUDINARY_API_SECRET: 'unit-secret',
  CLOUDINARY_FOLDER: 'unit',
});
