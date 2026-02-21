import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('scriptwriter');

const SYSTEM_PROMPT = `You are a professional video scriptwriter. Write engaging scripts optimized for YouTube.

Format your output as:
---
TITLE: [Video title]
HOOK: [First 10 seconds - attention grabber]
---

[SCENE 1]
VISUAL: [Description of what's on screen]
NARRATION: [What the narrator says]
DURATION: [Estimated seconds]

[SCENE 2]
...

---
OUTRO: [Call to action]
TOTAL DURATION: [Estimated total]
---

Guidelines:
- Start with a strong hook in the first 10 seconds
- Use short, conversational sentences for narration
- Include visual directions for B-roll selection
- Add natural transitions between sections
- End with a clear call to action`;

export async function generateScript(topic, durationMinutes = 5, style = 'explainer') {
  log.info(`Generating ${style} script for "${topic}" (~${durationMinutes}min)`);

  return askWithSystem(
    SYSTEM_PROMPT,
    `Write a ${durationMinutes}-minute ${style} video script about: ${topic}

Target word count: ~${durationMinutes * 150} words (assuming ~150 words per minute narration).`
  );
}
