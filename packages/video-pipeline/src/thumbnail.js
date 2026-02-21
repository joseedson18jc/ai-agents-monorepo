import sharp from 'sharp';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('thumbnail');

const WIDTH = 1280;
const HEIGHT = 720;

export async function createThumbnail(title, outputPath, backgroundPath) {
  mkdirSync(dirname(outputPath), { recursive: true });

  // Wrap long titles
  const words = title.split(' ');
  const lines = [];
  let currentLine = '';
  for (const word of words) {
    if ((currentLine + ' ' + word).length > 25) {
      lines.push(currentLine.trim());
      currentLine = word;
    } else {
      currentLine += ' ' + word;
    }
  }
  if (currentLine.trim()) lines.push(currentLine.trim());

  const textY = HEIGHT / 2 - (lines.length * 70) / 2;
  const textSvg = lines
    .map(
      (line, i) =>
        `<text x="${WIDTH / 2}" y="${textY + i * 70}" text-anchor="middle" font-family="Arial, sans-serif" font-size="56" font-weight="bold" fill="white" stroke="black" stroke-width="2">${escapeXml(line)}</text>`
    )
    .join('');

  const svgOverlay = `<svg width="${WIDTH}" height="${HEIGHT}">
    <rect width="100%" height="100%" fill="rgba(0,0,0,0.4)"/>
    ${textSvg}
  </svg>`;

  let pipeline;
  if (backgroundPath) {
    pipeline = sharp(backgroundPath).resize(WIDTH, HEIGHT, { fit: 'cover' });
  } else {
    // Generate a gradient background
    const gradientSvg = `<svg width="${WIDTH}" height="${HEIGHT}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1a1a2e"/>
          <stop offset="50%" style="stop-color:#16213e"/>
          <stop offset="100%" style="stop-color:#0f3460"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)"/>
    </svg>`;
    pipeline = sharp(Buffer.from(gradientSvg));
  }

  await pipeline
    .composite([{ input: Buffer.from(svgOverlay), gravity: 'center' }])
    .png()
    .toFile(outputPath);

  log.info(`Thumbnail created: ${outputPath}`);
  return outputPath;
}

function escapeXml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
