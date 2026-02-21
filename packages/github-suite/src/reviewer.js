import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';
import { truncate } from '@agents/shared/utils';

const log = createLogger('github-suite:reviewer');

const REVIEW_SYSTEM_PROMPT = `You are an expert code reviewer. Analyze the provided pull request diff and produce a thorough review.

Follow these code review best practices:
- Look for bugs, logic errors, and potential runtime exceptions
- Identify security vulnerabilities (injection, auth issues, data exposure)
- Flag performance concerns (unnecessary loops, missing indexes, N+1 queries)
- Check error handling completeness (missing catch blocks, unhandled promise rejections)
- Evaluate code clarity, naming conventions, and maintainability
- Note any missing input validation or edge case handling
- Suggest improvements where appropriate

Respond with valid JSON only (no markdown fences) in this exact structure:
{
  "issues": [
    {
      "severity": "critical" | "warning" | "suggestion",
      "file": "path/to/file",
      "line": "line number or range if identifiable, otherwise null",
      "description": "what the issue is",
      "suggestion": "how to fix it"
    }
  ],
  "summary": "brief overall assessment of the PR quality",
  "approval": "approve" | "request_changes" | "comment"
}`;

/**
 * Send a PR diff to Claude for AI-powered code review.
 * @param {object} prData - Pull request metadata from the GitHub API.
 * @param {string} diff   - The unified diff string for the PR.
 * @returns {Promise<object>} Structured review with issues, summary, and approval recommendation.
 */
export async function reviewPR(prData, diff) {
  log.info(`Reviewing PR #${prData.number}: ${prData.title}`);

  const prompt = `Review this pull request.

**Title:** ${prData.title}
**Author:** ${prData.user.login}
**Description:**
${prData.body || '(no description provided)'}

**Diff:**
\`\`\`diff
${truncate(diff, 80000)}
\`\`\`

Provide your review as JSON.`;

  try {
    const response = await askWithSystem(REVIEW_SYSTEM_PROMPT, prompt, { maxTokens: 8192 });

    const review = JSON.parse(response);
    log.info(
      `Review complete: ${review.issues.length} issue(s) found, recommendation: ${review.approval}`
    );
    return review;
  } catch (err) {
    log.error(`Failed to parse review response: ${err.message}`);
    throw new Error(`AI review failed: ${err.message}`);
  }
}
