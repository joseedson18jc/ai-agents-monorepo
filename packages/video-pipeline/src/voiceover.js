import { readFileSync, writeFileSync } from 'fs';
import axios from 'axios';
import { createLogger } from '@agents/shared/logger';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const log = createLogger('voiceover');

const ELEVENLABS_API = 'https://api.elevenlabs.io/v1';
const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM'; // Rachel

export async function generateVoiceover(scriptFile, outputPath, apiKey) {
  const script = readFileSync(scriptFile, 'utf-8');

  // Extract narration lines from script
  const narrationLines = script
    .split('\n')
    .filter((line) => line.startsWith('NARRATION:'))
    .map((line) => line.replace('NARRATION:', '').trim());

  const narrationText = narrationLines.length > 0
    ? narrationLines.join(' ')
    : script; // Fall back to full text

  log.info(`Generating voiceover for ${narrationText.length} characters`);

  const response = await axios.post(
    `${ELEVENLABS_API}/text-to-speech/${DEFAULT_VOICE_ID}`,
    {
      text: narrationText,
      model_id: 'eleven_monolingual_v1',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    },
    {
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      responseType: 'arraybuffer',
      timeout: 120000,
    }
  );

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, Buffer.from(response.data));
  log.info(`Voiceover saved: ${outputPath} (${response.data.byteLength} bytes)`);

  return outputPath;
}
