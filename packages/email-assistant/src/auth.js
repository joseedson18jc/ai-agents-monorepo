import { google } from 'googleapis';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { createLogger } from '@agents/shared/logger';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOKEN_PATH = resolve(__dirname, '../data/token.json');
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
];

const log = createLogger('email-auth');

function createOAuth2Client(config) {
  return new google.auth.OAuth2(
    config.GOOGLE_CLIENT_ID,
    config.GOOGLE_CLIENT_SECRET,
    config.GOOGLE_REDIRECT_URI,
  );
}

export function getAuthUrl(config) {
  const oauth2 = createOAuth2Client(config);
  return oauth2.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  });
}

export async function handleCallback(config, code) {
  const oauth2 = createOAuth2Client(config);
  const { tokens } = await oauth2.getToken(code);
  await mkdir(dirname(TOKEN_PATH), { recursive: true });
  await writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2));
  log.info('Token saved to data/token.json');
  return tokens;
}

export async function getAuthClient(config) {
  const oauth2 = createOAuth2Client(config);
  try {
    const raw = await readFile(TOKEN_PATH, 'utf-8');
    const tokens = JSON.parse(raw);
    oauth2.setCredentials(tokens);

    // Refresh token if expired
    oauth2.on('tokens', async (newTokens) => {
      const merged = { ...tokens, ...newTokens };
      await writeFile(TOKEN_PATH, JSON.stringify(merged, null, 2));
      log.info('Token refreshed and saved');
    });

    return oauth2;
  } catch {
    throw new Error(
      'Not authenticated. Run "email-assistant auth" first to authorize with Google.',
    );
  }
}
