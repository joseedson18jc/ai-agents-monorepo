#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { Coordinator } from './coordinator.js';
import { initQueue, getQueueStats } from './queue.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('content-system');

const program = new Command()
  .name('content')
  .description('Multi-agent content creation and distribution system')
  .version('1.0.0');

program
  .command('create <topic>')
  .description('Create content on a topic through the full agent pipeline')
  .option('-t, --type <type>', 'Content type (article, blog, social, newsletter)', 'article')
  .option('-a, --audience <audience>', 'Target audience', 'general')
  .action(async (topic, opts) => {
    loadConfig(configSchema);
    const db = initQueue();
    const coordinator = new Coordinator(db);

    log.info(`Starting content pipeline for: "${topic}"`);
    const taskId = await coordinator.createTask(topic, opts.type, opts.audience);
    const result = await coordinator.runPipeline(taskId);

    console.log('\n--- Final Content ---');
    console.log(result.content);
    console.log('\n--- SEO Metadata ---');
    console.log(result.seo);
  });

program
  .command('status')
  .description('Show queue and pipeline status')
  .action(() => {
    const db = initQueue();
    const stats = getQueueStats(db);
    console.log('Queue Status:');
    console.log(`  Pending: ${stats.pending}`);
    console.log(`  In Progress: ${stats.in_progress}`);
    console.log(`  Completed: ${stats.completed}`);
    console.log(`  Failed: ${stats.failed}`);
  });

program
  .command('research <topic>')
  .description('Run only the research agent')
  .action(async (topic) => {
    loadConfig(configSchema);
    const { research } = await import('./agents/researcher.js');
    const result = await research(topic);
    console.log(result);
  });

program
  .command('write <topic>')
  .description('Run research + writing agents')
  .option('-t, --type <type>', 'Content type', 'article')
  .action(async (topic, opts) => {
    loadConfig(configSchema);
    const { research } = await import('./agents/researcher.js');
    const { write } = await import('./agents/writer.js');

    log.info('Researching...');
    const researchData = await research(topic);
    log.info('Writing...');
    const draft = await write(researchData, opts.type);
    console.log(draft);
  });

program
  .command('optimize <file>')
  .description('Run SEO optimization on existing content')
  .action(async (file) => {
    loadConfig(configSchema);
    const { readFileSync } = await import('fs');
    const content = readFileSync(file, 'utf-8');
    const { optimizeSEO } = await import('./agents/seo.js');
    const result = await optimizeSEO(content);
    console.log(result);
  });

program.parse();
