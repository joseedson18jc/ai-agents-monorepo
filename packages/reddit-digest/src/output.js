import { writeFileSync } from 'fs';
import { resolve } from 'path';
import { formatDate } from '@agents/shared/utils';

export function writeDigest(content, outputPath) {
  const date = formatDate();
  const filePath = outputPath || resolve('data', `digest-${date}.md`);

  const header = `# Reddit Digest — ${date}\n\n`;
  writeFileSync(filePath, header + content, 'utf-8');

  return filePath;
}
