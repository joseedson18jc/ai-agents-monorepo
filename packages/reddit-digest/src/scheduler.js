import cron from 'node-cron';
import { createLogger } from '@agents/shared/logger';
import { scrapeSubreddits } from './scraper.js';
import { generateDigest } from './summarizer.js';
import { writeDigest } from './output.js';

const log = createLogger('reddit-scheduler');

export function startScheduler(schedule, subreddits, count = 10) {
  log.info(`Scheduler started. Next run based on cron: ${schedule}`);

  cron.schedule(schedule, async () => {
    log.info('Cron triggered — generating digest');
    try {
      const posts = await scrapeSubreddits(subreddits, count);
      const digest = await generateDigest(posts);
      const path = writeDigest(digest);
      log.info(`Digest saved to ${path}`);
    } catch (err) {
      log.error(`Digest generation failed: ${err.message}`);
    }
  });

  // Keep process alive
  log.info('Waiting for next scheduled run... (Ctrl+C to exit)');
}
