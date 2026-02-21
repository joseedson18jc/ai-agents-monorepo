#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { enumerateSubdomains } from './subdomain.js';
import { scanPorts } from './portscan.js';
import { checkVulnerabilities } from './vulnscan.js';
import { generateReport } from './reporter.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('security-scanner');

const program = new Command()
  .name('osint')
  .description('OSINT automation for authorized security testing')
  .version('1.0.0');

program.hook('preAction', () => {
  console.log('WARNING: Only scan targets you are authorized to test.');
  console.log('Unauthorized scanning may violate laws. Use responsibly.\n');
});

program
  .command('enumerate <domain>')
  .description('Enumerate subdomains for a domain')
  .option('-o, --output <path>', 'Output file path')
  .action(async (domain, opts) => {
    loadConfig(configSchema);
    log.info(`Enumerating subdomains for: ${domain}`);
    const subdomains = await enumerateSubdomains(domain);
    subdomains.forEach((s) => console.log(`  ${s.hostname} — ${s.ip || 'unresolved'}`));
    console.log(`\n${subdomains.length} subdomains found`);

    if (opts.output) {
      const { writeFileSync } = await import('fs');
      writeFileSync(opts.output, JSON.stringify(subdomains, null, 2));
      log.info(`Results saved to ${opts.output}`);
    }
  });

program
  .command('portscan <host>')
  .description('Scan common ports on a host')
  .option('-p, --ports <range>', 'Port range (e.g., "1-1024" or "80,443,8080")', '80,443,22,21,25,53,8080,8443,3306,5432')
  .option('-t, --timeout <ms>', 'Connection timeout in ms', '2000')
  .action(async (host, opts) => {
    loadConfig(configSchema);
    const timeout = parseInt(opts.timeout, 10);
    log.info(`Scanning ports on: ${host}`);
    const results = await scanPorts(host, opts.ports, timeout);
    results.forEach((r) => {
      if (r.open) console.log(`  Port ${r.port}: OPEN (${r.service || 'unknown'})`);
    });
    const openCount = results.filter((r) => r.open).length;
    console.log(`\n${openCount} open ports found`);
  });

program
  .command('vulncheck <host>')
  .description('Check for known vulnerabilities based on exposed services')
  .action(async (host) => {
    loadConfig(configSchema);
    log.info(`Checking vulnerabilities for: ${host}`);

    // First scan ports to identify services
    const portResults = await scanPorts(host, '80,443,22,21,25,8080,8443,3306,5432');
    const openPorts = portResults.filter((r) => r.open);

    if (openPorts.length === 0) {
      console.log('No open ports found. Cannot check vulnerabilities.');
      return;
    }

    const vulns = await checkVulnerabilities(host, openPorts);
    if (vulns.length === 0) {
      console.log('No known vulnerabilities identified.');
      return;
    }
    vulns.forEach((v) => {
      console.log(`  [${v.severity}] Port ${v.port}: ${v.description}`);
      if (v.recommendation) console.log(`    Fix: ${v.recommendation}`);
    });
  });

program
  .command('report <domain>')
  .description('Run full scan and generate OSINT report')
  .option('-o, --output <path>', 'Output report path', 'data/report.md')
  .action(async (domain, opts) => {
    loadConfig(configSchema);
    log.info(`Full OSINT scan for: ${domain}`);

    const subdomains = await enumerateSubdomains(domain);
    log.info(`Found ${subdomains.length} subdomains`);

    const allResults = [];
    for (const sub of subdomains.slice(0, 10)) {
      if (!sub.ip) continue;
      log.info(`Scanning ${sub.hostname}...`);
      const ports = await scanPorts(sub.hostname, '80,443,22,8080,8443');
      const openPorts = ports.filter((r) => r.open);
      allResults.push({ subdomain: sub, ports: openPorts });
    }

    const reportPath = await generateReport(domain, subdomains, allResults, opts.output);
    log.info(`Report saved to ${reportPath}`);
  });

program.parse();
