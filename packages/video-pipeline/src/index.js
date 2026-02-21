#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { z } from 'zod';
import { generateScript } from './scriptwriter.js';
import { generateVoiceover } from './voiceover.js';
import { findBroll } from './broll.js';
import { assembleVideo } from './editor.js';
import { createThumbnail } from './thumbnail.js';
import { runPipeline } from './pipeline.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ELEVENLABS_API_KEY: z.string().optional(),
  PEXELS_API_KEY: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('video-pipeline');

const program = new Command()
  .name('vidpipe')
  .description('AI-powered video production pipeline')
  .version('1.0.0');

program
  .command('script <topic>')
  .description('Generate a video script')
  .option('-d, --duration <minutes>', 'Target video duration in minutes', '5')
  .option('-s, --style <style>', 'Video style (tutorial, explainer, news, essay)', 'explainer')
  .action(async (topic, opts) => {
    loadConfig(configSchema);
    const script = await generateScript(topic, opts.duration, opts.style);
    console.log(script);
  });

program
  .command('voiceover <scriptFile>')
  .description('Generate voiceover audio from a script')
  .option('-o, --output <path>', 'Output audio file path', 'data/voiceover.mp3')
  .action(async (scriptFile, opts) => {
    const config = loadConfig(configSchema);
    if (!config.ELEVENLABS_API_KEY) {
      log.error('ELEVENLABS_API_KEY required for voiceover generation');
      process.exit(1);
    }
    await generateVoiceover(scriptFile, opts.output, config.ELEVENLABS_API_KEY);
    log.info(`Voiceover saved to ${opts.output}`);
  });

program
  .command('broll <query>')
  .description('Find B-roll footage for a topic')
  .option('-n, --count <number>', 'Number of clips to find', '5')
  .option('-o, --output <dir>', 'Output directory', 'data/broll')
  .action(async (query, opts) => {
    const config = loadConfig(configSchema);
    if (!config.PEXELS_API_KEY) {
      log.error('PEXELS_API_KEY required for B-roll search');
      process.exit(1);
    }
    const clips = await findBroll(query, parseInt(opts.count, 10), config.PEXELS_API_KEY);
    clips.forEach((c, i) => console.log(`${i + 1}. ${c.url} (${c.duration}s)`));
  });

program
  .command('thumbnail <title>')
  .description('Generate a video thumbnail')
  .option('-b, --background <path>', 'Background image path')
  .option('-o, --output <path>', 'Output file path', 'data/thumbnail.png')
  .action(async (title, opts) => {
    loadConfig(configSchema);
    await createThumbnail(title, opts.output, opts.background);
    log.info(`Thumbnail saved to ${opts.output}`);
  });

program
  .command('produce <topic>')
  .description('Run the full production pipeline')
  .option('-d, --duration <minutes>', 'Target duration', '5')
  .option('-s, --style <style>', 'Video style', 'explainer')
  .option('-o, --output <dir>', 'Output directory', 'data/output')
  .action(async (topic, opts) => {
    const config = loadConfig(configSchema);
    await runPipeline(topic, opts, config);
  });

program.parse();
