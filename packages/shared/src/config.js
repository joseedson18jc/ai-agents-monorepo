import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';

// Load .env from monorepo root
loadEnv({ path: resolve(process.cwd(), '../../.env') });
// Also try local .env
loadEnv();

export function loadConfig(schema) {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const missing = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    console.error(`Configuration errors:\n${missing}`);
    process.exit(1);
  }
  return result.data;
}

export function getEnv(key, fallback) {
  return process.env[key] ?? fallback;
}
