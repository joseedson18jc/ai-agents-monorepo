#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { collectLocalMetrics, collectRemoteMetrics } from './monitor.js';
import { analyzeMetrics } from './detector.js';
import { executePlaybook, listPlaybooks } from './healer.js';
import { logIncident, getRecentIncidents } from './learner.js';
import { startMonitoring } from './scheduler.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  SSH_HOST: z.string().optional(),
  SSH_USER: z.string().optional(),
  SSH_KEY_PATH: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('self-healing');

const program = new Command()
  .name('selfheal')
  .description('Self-healing server monitoring and remediation')
  .version('1.0.0');

program
  .command('check')
  .description('Run a one-time health check')
  .option('-r, --remote', 'Check remote server via SSH')
  .action(async (opts) => {
    const config = loadConfig(configSchema);

    log.info(opts.remote ? 'Running remote health check...' : 'Running local health check...');

    const metrics = opts.remote
      ? await collectRemoteMetrics(config)
      : await collectLocalMetrics();

    console.log('\n--- Health Report ---');
    console.log(`CPU Usage: ${metrics.cpu.toFixed(1)}%`);
    console.log(`Memory Used: ${metrics.memUsedPercent.toFixed(1)}%`);
    console.log(`Disk Used: ${metrics.diskUsedPercent.toFixed(1)}%`);
    console.log(`Load Average: ${metrics.loadAvg.join(', ')}`);
    console.log(`Uptime: ${(metrics.uptime / 3600).toFixed(1)} hours`);
    console.log(`Processes: ${metrics.processCount}`);

    const analysis = await analyzeMetrics(metrics);
    if (analysis.issues.length > 0) {
      console.log('\n--- Issues Detected ---');
      analysis.issues.forEach((issue, i) => {
        console.log(`${i + 1}. [${issue.severity}] ${issue.description}`);
        if (issue.playbook) console.log(`   Suggested fix: ${issue.playbook}`);
      });
    } else {
      console.log('\nAll systems healthy.');
    }
  });

program
  .command('heal <playbook>')
  .description('Execute a remediation playbook')
  .option('-r, --remote', 'Execute on remote server')
  .option('--dry-run', 'Show what would be done without executing')
  .action(async (playbook, opts) => {
    const config = loadConfig(configSchema);

    if (opts.dryRun) {
      const pb = listPlaybooks().find((p) => p.name === playbook);
      if (!pb) {
        console.log(`Unknown playbook: ${playbook}`);
        console.log('Available:', listPlaybooks().map((p) => p.name).join(', '));
        return;
      }
      console.log(`Playbook: ${pb.name}`);
      console.log(`Description: ${pb.description}`);
      console.log(`Steps: ${pb.steps.join(', ')}`);
      return;
    }

    log.info(`Executing playbook: ${playbook}`);
    const result = await executePlaybook(playbook, config, opts.remote);
    logIncident(playbook, result);
    console.log(`Result: ${result.success ? 'SUCCESS' : 'FAILED'}`);
    if (result.output) console.log(result.output);
  });

program
  .command('playbooks')
  .description('List available remediation playbooks')
  .action(() => {
    const playbooks = listPlaybooks();
    playbooks.forEach((pb) => {
      console.log(`  ${pb.name}: ${pb.description}`);
    });
  });

program
  .command('history')
  .description('Show recent incident history')
  .option('-n, --count <number>', 'Number of incidents', '20')
  .action((opts) => {
    const incidents = getRecentIncidents(parseInt(opts.count, 10));
    if (incidents.length === 0) {
      console.log('No incidents recorded.');
      return;
    }
    incidents.forEach((inc) => {
      console.log(`[${inc.timestamp}] ${inc.playbook} — ${inc.success ? 'OK' : 'FAIL'}`);
    });
  });

program
  .command('monitor')
  .description('Start continuous monitoring')
  .option('-i, --interval <minutes>', 'Check interval in minutes', '5')
  .option('-r, --remote', 'Monitor remote server')
  .action(async (opts) => {
    const config = loadConfig(configSchema);
    const interval = parseInt(opts.interval, 10);
    startMonitoring(config, interval, opts.remote);
  });

program.parse();
