#!/usr/bin/env node
// Publish a JavaScript-only update to an EAS Update channel, then upload the
// bundle's source maps to Sentry so stack traces from the update are readable.
//
// Usage: npm run update:production -- "Short description of the change"
//        npm run update:preview -- "..."
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHANNELS = ['production', 'preview'];
const [channel, message] = process.argv.slice(2);

if (!CHANNELS.includes(channel) || !message) {
  console.error(`Usage: node scripts/publish-update.js <${CHANNELS.join('|')}> "<message>"`);
  process.exit(1);
}
// Read only SENTRY_AUTH_TOKEN from the repo's .env.local: loading the whole
// file would leak local EXPO_PUBLIC_* values (e.g. a localhost API URL) into
// the published bundle.
function tokenFromEnvLocal() {
  const envPath = path.join(__dirname, '..', '..', '.env.local');
  if (!fs.existsSync(envPath)) return undefined;
  const line = fs
    .readFileSync(envPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('SENTRY_AUTH_TOKEN='));
  return line?.slice('SENTRY_AUTH_TOKEN='.length).trim().replace(/^["']|["']$/g, '') || undefined;
}

process.env.SENTRY_AUTH_TOKEN ||= tokenFromEnvLocal();
if (!process.env.SENTRY_AUTH_TOKEN) {
  console.error('SENTRY_AUTH_TOKEN is not set (in your shell or the repo .env.local). It is needed to upload source maps to Sentry.');
  console.error('Create one at sentry.io > Organization Settings > Auth Tokens, then `export SENTRY_AUTH_TOKEN=...`.');
  process.exit(1);
}

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: 'inherit', env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// `eas update` ignores the build profile's `env` in eas.json, which is where
// EXPO_PUBLIC_API_BASE_URL lives; without it the app falls back to
// http://localhost:4321. Apply the profile's env so updates match builds.
const buildEnv = require('../eas.json').build[channel].env ?? {};

// --environment pulls the EAS env vars with plain-text or sensitive visibility
// (e.g. the Sentry DSN). Secret-visibility vars are NOT included.
run(
  'npx',
  ['eas', 'update', '--channel', channel, '--environment', channel, '--message', message],
  { ...process.env, ...buildEnv }
);
// eas update exports the bundle to dist/ by default.
run('npx', ['sentry-expo-upload-sourcemaps', 'dist']);
