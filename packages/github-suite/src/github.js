import { Octokit } from '@octokit/rest';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('github-suite:github');

let clientInstance = null;

/**
 * Get or create an authenticated Octokit client.
 * @param {string} token - GitHub personal access token.
 * @returns {Octokit}
 */
export function getClient(token) {
  if (!clientInstance) {
    clientInstance = new Octokit({ auth: token });
    log.info('Octokit client initialized');
  }
  return clientInstance;
}

/**
 * Fetch a pull request by number.
 * @param {string} owner - Repository owner.
 * @param {string} repo  - Repository name.
 * @param {number} number - PR number.
 * @returns {Promise<object>} Pull request data from the GitHub API.
 */
export async function getPullRequest(owner, repo, number) {
  const client = clientInstance;
  if (!client) throw new Error('Octokit client not initialized. Call getClient(token) first.');

  log.info(`Fetching PR #${number} from ${owner}/${repo}`);
  const { data } = await client.pulls.get({ owner, repo, pull_number: number });
  return data;
}

/**
 * Fetch the diff for a pull request.
 * @param {string} owner  - Repository owner.
 * @param {string} repo   - Repository name.
 * @param {number} number - PR number.
 * @returns {Promise<string>} The unified diff as a string.
 */
export async function getPullRequestDiff(owner, repo, number) {
  const client = clientInstance;
  if (!client) throw new Error('Octokit client not initialized. Call getClient(token) first.');

  log.info(`Fetching diff for PR #${number} from ${owner}/${repo}`);
  const { data } = await client.pulls.get({
    owner,
    repo,
    pull_number: number,
    mediaType: { format: 'diff' },
  });
  return data;
}

/**
 * List open issues for a repository.
 * @param {string} owner - Repository owner.
 * @param {string} repo  - Repository name.
 * @returns {Promise<object[]>} Array of issue objects.
 */
export async function listOpenIssues(owner, repo) {
  const client = clientInstance;
  if (!client) throw new Error('Octokit client not initialized. Call getClient(token) first.');

  log.info(`Listing open issues for ${owner}/${repo}`);
  const { data } = await client.issues.listForRepo({
    owner,
    repo,
    state: 'open',
    per_page: 100,
  });

  // Filter out pull requests (GitHub API returns PRs as issues too)
  return data.filter((issue) => !issue.pull_request);
}

/**
 * Add a comment to an issue or pull request.
 * @param {string} owner       - Repository owner.
 * @param {string} repo        - Repository name.
 * @param {number} issueNumber - Issue or PR number.
 * @param {string} body        - Comment body (Markdown).
 * @returns {Promise<object>} Created comment data.
 */
export async function addComment(owner, repo, issueNumber, body) {
  const client = clientInstance;
  if (!client) throw new Error('Octokit client not initialized. Call getClient(token) first.');

  log.info(`Adding comment to #${issueNumber} in ${owner}/${repo}`);
  const { data } = await client.issues.createComment({
    owner,
    repo,
    issue_number: issueNumber,
    body,
  });
  return data;
}

/**
 * Add labels to an issue or pull request.
 * @param {string}   owner       - Repository owner.
 * @param {string}   repo        - Repository name.
 * @param {number}   issueNumber - Issue or PR number.
 * @param {string[]} labels      - Array of label names to add.
 * @returns {Promise<object[]>} Updated labels array.
 */
export async function addLabels(owner, repo, issueNumber, labels) {
  const client = clientInstance;
  if (!client) throw new Error('Octokit client not initialized. Call getClient(token) first.');

  log.info(`Adding labels [${labels.join(', ')}] to #${issueNumber} in ${owner}/${repo}`);
  const { data } = await client.issues.addLabels({
    owner,
    repo,
    issue_number: issueNumber,
    labels,
  });
  return data;
}
