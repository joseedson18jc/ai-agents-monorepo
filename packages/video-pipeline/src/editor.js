import ffmpeg from 'fluent-ffmpeg';
import { createLogger } from '@agents/shared/logger';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const log = createLogger('editor');

export function assembleVideo(audioPath, clipPaths, outputPath) {
  return new Promise((resolve, reject) => {
    mkdirSync(dirname(outputPath), { recursive: true });

    if (clipPaths.length === 0) {
      log.warn('No B-roll clips provided, creating audio-only output');
      ffmpeg(audioPath)
        .output(outputPath)
        .on('end', () => {
          log.info(`Audio-only output saved to ${outputPath}`);
          resolve(outputPath);
        })
        .on('error', reject)
        .run();
      return;
    }

    // Create concat file content for ffmpeg
    const command = ffmpeg();

    // Add each clip as input
    clipPaths.forEach((clip) => command.input(clip));

    // Add audio
    command.input(audioPath);

    command
      .complexFilter([
        // Concatenate video clips
        ...clipPaths.map((_, i) => ({
          filter: 'scale',
          options: { w: 1920, h: 1080, force_original_aspect_ratio: 'decrease' },
          inputs: `${i}:v`,
          outputs: `scaled${i}`,
        })),
        ...clipPaths.map((_, i) => ({
          filter: 'pad',
          options: { w: 1920, h: 1080, x: '(ow-iw)/2', y: '(oh-ih)/2' },
          inputs: `scaled${i}`,
          outputs: `padded${i}`,
        })),
        {
          filter: 'concat',
          options: { n: clipPaths.length, v: 1, a: 0 },
          inputs: clipPaths.map((_, i) => `padded${i}`),
          outputs: 'v',
        },
      ])
      .outputOptions(['-map', '[v]', '-map', `${clipPaths.length}:a`, '-shortest'])
      .output(outputPath)
      .on('start', (cmd) => log.debug(`ffmpeg: ${cmd}`))
      .on('end', () => {
        log.info(`Video assembled: ${outputPath}`);
        resolve(outputPath);
      })
      .on('error', (err) => {
        log.error(`ffmpeg error: ${err.message}`);
        reject(err);
      })
      .run();
  });
}
