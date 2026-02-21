import { promises as dns } from 'dns';
import axios from 'axios';
import { createLogger } from '@agents/shared/logger';
import { sleep } from '@agents/shared/utils';

const log = createLogger('subdomain');

// Common subdomain prefixes to check
const COMMON_PREFIXES = [
  'www', 'mail', 'ftp', 'webmail', 'smtp', 'pop', 'ns1', 'ns2',
  'blog', 'dev', 'staging', 'api', 'app', 'admin', 'portal',
  'cdn', 'static', 'assets', 'media', 'docs', 'wiki', 'git',
  'ci', 'test', 'demo', 'beta', 'alpha', 'vpn', 'remote',
  'mx', 'email', 'cloud', 'db', 'sql', 'backup', 'monitor',
  'status', 'dashboard', 'panel', 'auth', 'sso', 'login',
];

export async function enumerateSubdomains(domain) {
  const found = new Map();

  // Method 1: DNS brute force with common prefixes
  log.info('Checking common subdomain prefixes...');
  const dnsResults = await dnsEnumerate(domain);
  dnsResults.forEach((r) => found.set(r.hostname, r));

  // Method 2: Certificate Transparency logs
  log.info('Querying certificate transparency logs...');
  const ctResults = await ctLogSearch(domain);
  ctResults.forEach((r) => {
    if (!found.has(r.hostname)) found.set(r.hostname, r);
  });

  return Array.from(found.values()).sort((a, b) => a.hostname.localeCompare(b.hostname));
}

async function dnsEnumerate(domain) {
  const results = [];

  for (const prefix of COMMON_PREFIXES) {
    const hostname = `${prefix}.${domain}`;
    try {
      const addresses = await dns.resolve4(hostname);
      if (addresses.length > 0) {
        results.push({ hostname, ip: addresses[0], source: 'dns' });
        log.debug(`Found: ${hostname} → ${addresses[0]}`);
      }
    } catch {
      // Domain doesn't resolve — skip
    }
    await sleep(100); // Rate limit
  }

  return results;
}

async function ctLogSearch(domain) {
  try {
    const { data } = await axios.get(
      `https://crt.sh/?q=%.${domain}&output=json`,
      { timeout: 15000 }
    );

    const hostnames = new Set();
    data.forEach((cert) => {
      const names = cert.name_value.split('\n');
      names.forEach((name) => {
        const cleaned = name.replace('*.', '').trim().toLowerCase();
        if (cleaned.endsWith(domain) && cleaned !== domain) {
          hostnames.add(cleaned);
        }
      });
    });

    const results = [];
    for (const hostname of hostnames) {
      try {
        const addresses = await dns.resolve4(hostname);
        results.push({ hostname, ip: addresses[0], source: 'ct' });
      } catch {
        results.push({ hostname, ip: null, source: 'ct' });
      }
    }

    return results;
  } catch (err) {
    log.warn(`CT log search failed: ${err.message}`);
    return [];
  }
}
