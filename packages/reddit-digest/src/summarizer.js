import { askWithSystem } from '@agents/shared/ai';
import { chunk } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('reddit-summarizer');

const SYSTEM_PROMPT = `You are a tech news digest curator. Given a list of Reddit posts, create a well-organized daily digest in Markdown format.

Guidelines:
- Group posts by subreddit
- For each post, write a 1-2 sentence summary highlighting why it's interesting
- Include the post score and comment count as indicators of community interest
- Add a "Top Picks" section at the top with the 3 most noteworthy posts
- Include links to the original posts
- Keep the tone informative and concise`;

export async function generateDigest(posts) {
  if (posts.length === 0) {
    return '# Reddit Digest\n\nNo posts found for today.';
  }

  const batches = chunk(posts, 20);
  const sections = [];

  for (const batch of batches) {
    const postsText = batch
      .map(
        (p, i) =>
          `${i + 1}. [r/${p.subreddit}] "${p.title}" by u/${p.author}\n   Score: ${p.score} | Comments: ${p.numComments}\n   ${p.selftext ? `Preview: ${p.selftext.slice(0, 200)}` : ''}\n   Link: ${p.permalink}`
      )
      .join('\n\n');

    log.debug(`Summarizing batch of ${batch.length} posts`);

    const summary = await askWithSystem(
      SYSTEM_PROMPT,
      `Here are today's Reddit posts:\n\n${postsText}\n\nGenerate the digest.`
    );

    sections.push(summary);
  }

  return sections.join('\n\n---\n\n');
}
