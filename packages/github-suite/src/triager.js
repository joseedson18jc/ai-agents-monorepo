import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';
import { truncate, chunk } from '@agents/shared/utils';

const log = createLogger('github-suite:triager');

const TRIAGE_PROMPT_PREFIX = `You are an expert issue triager for a software project. Classify each GitHub issue into exactly one category and explain your reasoning.

Categories:
- **bug**: Something is broken or not working as expected
- **feature**: A request for new functionality or enhancement
- **question**: A question about usage, configuration, or behavior
- **documentation**: Missing, incorrect, or unclear documentation

For each issue, respond with valid JSON only (no markdown fences) as an array:
[
  {
    "issueNumber": <number>,
    "label": "bug" | "feature" | "question" | "documentation",
    "reason": "brief explanation of why this classification was chosen"
  }
]

Here are the issues to classify:
`;

/**
 * Send open issues to Claude for AI-powered triage and classification.
 * Issues are batched to stay within prompt size limits.
 * @param {object[]} issues - Array of GitHub issue objects.
 * @returns {Promise<Array<{issueNumber: number, label: string, reason: string}>>}
 */
export async function triageIssues(issues) {
  if (issues.length === 0) {
    log.info('No issues to triage');
    return [];
  }

  log.info(`Triaging ${issues.length} issue(s)`);

  // Batch issues in groups of 15 to avoid oversized prompts
  const batches = chunk(issues, 15);
  const results = [];

  for (const [index, batch] of batches.entries()) {
    log.info(`Processing batch ${index + 1}/${batches.length} (${batch.length} issues)`);

    const issueDescriptions = batch
      .map((issue) => {
        const body = truncate(issue.body || '(no body)', 1000);
        const labels = issue.labels.map((l) => l.name).join(', ') || '(none)';
        return `---
Issue #${issue.number}: ${issue.title}
Current labels: ${labels}
Body: ${body}`;
      })
      .join('\n\n');

    const prompt = `${TRIAGE_PROMPT_PREFIX}\n${issueDescriptions}`;

    try {
      const classifications = await askJSON(prompt, { maxTokens: 4096 });

      if (!Array.isArray(classifications)) {
        log.warn(`Batch ${index + 1}: unexpected response format, skipping`);
        continue;
      }

      results.push(...classifications);
      log.info(`Batch ${index + 1}: classified ${classifications.length} issue(s)`);
    } catch (err) {
      log.error(`Batch ${index + 1} failed: ${err.message}`);
      // Continue with remaining batches instead of failing completely
    }
  }

  log.info(`Triage complete: ${results.length} issue(s) classified`);
  return results;
}
