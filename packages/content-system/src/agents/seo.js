import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('agent:seo');

export async function optimizeSEO(content) {
  log.info('Running SEO optimization');

  return askJSON(
    `You are an SEO specialist. Analyze the following content and provide SEO optimization recommendations.

Content:
${content}

Return a JSON object with:
- "title": optimized page title (50-60 chars)
- "metaDescription": meta description (150-160 chars)
- "keywords": array of 5-10 target keywords
- "headingSuggestions": array of suggested H2 headings
- "readabilityScore": estimated score (1-100)
- "improvements": array of specific SEO improvement suggestions
- "socialSnippets": {"twitter": "...", "linkedin": "..."} - platform-specific sharing text`
  );
}
