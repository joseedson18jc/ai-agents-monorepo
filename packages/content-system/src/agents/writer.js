import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('agent:writer');

const STYLE_PROMPTS = {
  article: 'Write a well-structured article with an engaging introduction, clear sections, and a compelling conclusion.',
  blog: 'Write a conversational blog post that is engaging and easy to read. Use personal anecdotes and a friendly tone.',
  social: 'Write a concise, punchy social media post optimized for engagement. Include hashtag suggestions.',
  newsletter: 'Write a newsletter-style piece with a personal greeting, curated insights, and a clear call-to-action.',
};

export async function write(researchData, contentType = 'article') {
  log.info(`Writing ${contentType} from research data`);

  const styleGuide = STYLE_PROMPTS[contentType] || STYLE_PROMPTS.article;

  return askWithSystem(
    `You are a professional content writer. ${styleGuide}

Use the research notes provided to create high-quality content. Do not fabricate facts — only use information from the research.`,
    `Based on the following research, write a ${contentType}:\n\n${researchData}`
  );
}
