import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('agent:researcher');

const SYSTEM_PROMPT = `You are a research specialist. Given a topic, produce comprehensive research notes that a writer can use to create content.

Include:
- Key facts and statistics (cite sources where possible)
- Different perspectives and angles
- Recent developments and trends
- Common questions people have about this topic
- Relevant examples and case studies

Format as structured research notes with clear sections.`;

export async function research(topic) {
  log.info(`Researching: "${topic}"`);

  return askWithSystem(
    SYSTEM_PROMPT,
    `Research the following topic thoroughly and provide comprehensive notes:\n\nTopic: ${topic}`
  );
}
