import axios from 'axios';
import { sleep } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('reddit-scraper');

const REDDIT_BASE = 'https://old.reddit.com/r';
const USER_AGENT = 'RedditDigestBot/1.0 (educational project)';
const RATE_LIMIT_MS = 2000;

export async function scrapeSubreddit(subreddit, count = 10) {
  const url = `${REDDIT_BASE}/${subreddit}.json?limit=${count}`;
  log.debug(`Fetching ${url}`);

  const response = await axios.get(url, {
    headers: { 'User-Agent': USER_AGENT },
    timeout: 10000,
  });

  const posts = response.data?.data?.children || [];

  return posts.map((child) => {
    const p = child.data;
    return {
      subreddit,
      title: p.title,
      author: p.author,
      score: p.score,
      numComments: p.num_comments,
      url: p.url,
      permalink: `https://reddit.com${p.permalink}`,
      selftext: p.selftext?.slice(0, 500) || '',
      createdUtc: new Date(p.created_utc * 1000).toISOString(),
    };
  });
}

export async function scrapeSubreddits(subreddits, count = 10) {
  const allPosts = [];

  for (const sub of subreddits) {
    try {
      const posts = await scrapeSubreddit(sub, count);
      allPosts.push(...posts);
      log.info(`r/${sub}: ${posts.length} posts`);
    } catch (err) {
      log.error(`Failed to scrape r/${sub}: ${err.message}`);
    }
    await sleep(RATE_LIMIT_MS);
  }

  return allPosts;
}
