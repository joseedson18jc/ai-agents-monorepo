#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { scrapeSubreddits } from './scraper.js';
import { generateDigest } from './summarizer.js';
import { writeDigest } from './output.js';
import { startScheduler } from './scheduler.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  REDDIT_SUBREDDITS: z.string().default('technology,programming,javascript'),
  REDDIT_DIGEST_SCHEDULE: z.string().default('0 8 * * *'),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('reddit-digest');

const program = new Command()
  .name('reddit-digest')
  .description('Scrape subreddits and generate AI-powered daily digests')
  .version('1.0.0');

program
  .command('digest')
  .description('Generate a digest right now')
  .option('-s, --subreddits <list>', 'Comma-separated subreddits')
  .option('-n, --count <number>', 'Number of posts per subreddit', '10')
  .option('-o, --output <path>', 'Output file path')
  .action(async (opts) => {
    const config = loadConfig(configSchema);
    const subreddits = (opts.subreddits || config.REDDIT_SUBREDDITS).split(',').map((s) => s.trim());
    const count = parseInt(opts.count, 10);

    log.info(`Fetching top ${count} posts from: ${subreddits.join(', ')}`);

    const posts = await scrapeSubreddits(subreddits, count);
    log.info(`Scraped ${posts.length} posts total`);

    const digest = await generateDigest(posts);
    const outputPath = writeDigest(digest, opts.output);
    log.info(`Digest written to ${outputPath}`);
  });

program
  .command('schedule')
  .description('Run on a cron schedule')
  .action(async () => {
    const config = loadConfig(configSchema);
    const subreddits = config.REDDIT_SUBREDDITS.split(',').map((s) => s.trim());

    log.info(`Scheduling digest for: ${subreddits.join(', ')}`);
    log.info(`Cron: ${config.REDDIT_DIGEST_SCHEDULE}`);

    startScheduler(config.REDDIT_DIGEST_SCHEDULE, subreddits);
  });

program.parse();
