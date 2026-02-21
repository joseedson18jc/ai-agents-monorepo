import axios from 'axios';
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('broll');

const PEXELS_API = 'https://api.pexels.com/videos';

export async function findBroll(query, count = 5, apiKey) {
  log.info(`Searching Pexels for "${query}" (${count} clips)`);

  const response = await axios.get(`${PEXELS_API}/search`, {
    params: { query, per_page: count, orientation: 'landscape' },
    headers: { Authorization: apiKey },
    timeout: 15000,
  });

  return response.data.videos.map((video) => {
    const hdFile = video.video_files.find((f) => f.quality === 'hd') || video.video_files[0];
    return {
      id: video.id,
      url: hdFile.link,
      width: hdFile.width,
      height: hdFile.height,
      duration: video.duration,
      photographer: video.user.name,
    };
  });
}

export async function downloadClip(clipUrl, outputDir, filename) {
  mkdirSync(outputDir, { recursive: true });
  const outputPath = resolve(outputDir, filename);

  log.debug(`Downloading clip to ${outputPath}`);
  const response = await axios.get(clipUrl, {
    responseType: 'arraybuffer',
    timeout: 60000,
  });

  writeFileSync(outputPath, Buffer.from(response.data));
  return outputPath;
}
