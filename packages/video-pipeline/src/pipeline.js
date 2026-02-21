import { resolve, join } from 'path';
import { writeFileSync, mkdirSync } from 'fs';
import { createLogger } from '@agents/shared/logger';
import { generateScript } from './scriptwriter.js';
import { generateVoiceover } from './voiceover.js';
import { findBroll, downloadClip } from './broll.js';
import { assembleVideo } from './editor.js';
import { createThumbnail } from './thumbnail.js';

const log = createLogger('pipeline');

export async function runPipeline(topic, opts, config) {
  const outputDir = resolve(opts.output);
  mkdirSync(outputDir, { recursive: true });

  log.info(`Starting full pipeline for: "${topic}"`);

  // Step 1: Generate script
  log.info('[1/5] Generating script...');
  const script = await generateScript(topic, opts.duration, opts.style);
  const scriptPath = join(outputDir, 'script.md');
  writeFileSync(scriptPath, script, 'utf-8');
  log.info(`Script saved to ${scriptPath}`);

  // Step 2: Generate voiceover (if API key available)
  let audioPath = null;
  if (config.ELEVENLABS_API_KEY) {
    log.info('[2/5] Generating voiceover...');
    audioPath = join(outputDir, 'voiceover.mp3');
    await generateVoiceover(scriptPath, audioPath, config.ELEVENLABS_API_KEY);
  } else {
    log.warn('[2/5] Skipping voiceover (no ELEVENLABS_API_KEY)');
  }

  // Step 3: Find and download B-roll
  let clipPaths = [];
  if (config.PEXELS_API_KEY) {
    log.info('[3/5] Finding B-roll footage...');
    const clips = await findBroll(topic, 5, config.PEXELS_API_KEY);
    const brollDir = join(outputDir, 'broll');
    for (let i = 0; i < clips.length; i++) {
      const path = await downloadClip(clips[i].url, brollDir, `clip-${i}.mp4`);
      clipPaths.push(path);
    }
    log.info(`Downloaded ${clipPaths.length} B-roll clips`);
  } else {
    log.warn('[3/5] Skipping B-roll (no PEXELS_API_KEY)');
  }

  // Step 4: Assemble video
  if (audioPath && clipPaths.length > 0) {
    log.info('[4/5] Assembling video...');
    const videoPath = join(outputDir, 'video.mp4');
    await assembleVideo(audioPath, clipPaths, videoPath);
  } else {
    log.warn('[4/5] Skipping video assembly (missing audio or clips)');
  }

  // Step 5: Create thumbnail
  log.info('[5/5] Creating thumbnail...');
  const thumbnailPath = join(outputDir, 'thumbnail.png');
  await createThumbnail(topic, thumbnailPath);

  log.info('Pipeline complete!');
  log.info(`Output directory: ${outputDir}`);

  return { scriptPath, audioPath, clipPaths, outputDir };
}
