#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { generateInvoice } from './invoicer.js';
import { generateReport } from './reporter.js';
import { extractData } from './dataentry.js';
import { initStore, addClient, listClients, getFollowUps } from './store.js';
import { checkFollowUps } from './followup.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('business-automator');

const program = new Command()
  .name('bizauto')
  .description('AI-powered business task automation')
  .version('1.0.0');

program
  .command('invoice')
  .description('Generate an invoice')
  .requiredOption('-c, --client <name>', 'Client name')
  .requiredOption('-i, --items <json>', 'Items JSON: [{"description":"...","qty":1,"rate":100}]')
  .option('-o, --output <path>', 'Output PDF path', 'data/invoice.pdf')
  .action(async (opts) => {
    loadConfig(configSchema);
    const items = JSON.parse(opts.items);
    const path = await generateInvoice(opts.client, items, opts.output);
    log.info(`Invoice generated: ${path}`);
  });

program
  .command('report')
  .description('Generate a business report')
  .requiredOption('-t, --type <type>', 'Report type (summary, clients, revenue)')
  .option('-f, --format <format>', 'Output format (pdf, excel)', 'pdf')
  .option('-o, --output <path>', 'Output file path')
  .action(async (opts) => {
    loadConfig(configSchema);
    const db = initStore();
    const path = await generateReport(db, opts.type, opts.format, opts.output);
    log.info(`Report generated: ${path}`);
  });

program
  .command('extract <input>')
  .description('Extract structured data from unstructured text')
  .action(async (input) => {
    loadConfig(configSchema);
    const { readFileSync } = await import('fs');
    const text = input.endsWith('.txt') ? readFileSync(input, 'utf-8') : input;
    const data = await extractData(text);
    console.log(JSON.stringify(data, null, 2));
  });

program
  .command('client-add')
  .description('Add a new client')
  .requiredOption('-n, --name <name>', 'Client name')
  .option('-e, --email <email>', 'Client email')
  .option('-p, --phone <phone>', 'Client phone')
  .option('--notes <notes>', 'Notes')
  .action((opts) => {
    const db = initStore();
    addClient(db, opts);
    log.info(`Client added: ${opts.name}`);
  });

program
  .command('clients')
  .description('List all clients')
  .action(() => {
    const db = initStore();
    const clients = listClients(db);
    clients.forEach((c) => {
      console.log(`  ${c.id}. ${c.name} (${c.email || 'no email'}) — last contact: ${c.last_contact || 'never'}`);
    });
  });

program
  .command('follow-ups')
  .description('Check for pending follow-ups')
  .action(async () => {
    loadConfig(configSchema);
    const db = initStore();
    const followUps = await checkFollowUps(db);
    if (followUps.length === 0) {
      console.log('No pending follow-ups.');
      return;
    }
    followUps.forEach((f) => {
      console.log(`  [${f.priority}] ${f.clientName}: ${f.suggestion}`);
    });
  });

program.parse();
