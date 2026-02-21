import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';
import { truncate } from '@agents/shared/utils';

const log = createLogger('github-suite:standards');

const LARGE_PR_THRESHOLD = 500;
const VERY_LARGE_PR_THRESHOLD = 1500;

const AI_STANDARDS_SYSTEM_PROMPT = `You are a code standards compliance checker. Analyze the provided pull request diff for adherence to common code quality standards.

Focus on:
- Naming conventions (variables, functions, files)
- Code organization and modularity
- Comments and documentation quality
- Consistent formatting patterns
- Anti-patterns and code smells
- Proper use of language idioms

Respond with valid JSON only (no markdown fences) in this structure:
{
  "findings": [
    {
      "category": "naming" | "organization" | "documentation" | "formatting" | "anti-pattern" | "idiom",
      "severity": "error" | "warning" | "info",
      "description": "what the issue is",
      "file": "path/to/file if identifiable",
      "suggestion": "how to improve"
    }
  ],
  "overallScore": <number 1-10>,
  "summary": "brief overall assessment"
}`;

/**
 * Run heuristic checks on a PR diff.
 * @param {object} prData - Pull request metadata.
 * @param {string} diff   - Unified diff string.
 * @returns {object[]} Array of heuristic findings.
 */
function runHeuristicChecks(prData, diff) {
  const findings = [];
  const diffLines = diff.split('\n');
  const addedLines = diffLines.filter((l) => l.startsWith('+') && !l.startsWith('+++')).length;
  const removedLines = diffLines.filter((l) => l.startsWith('-') && !l.startsWith('---')).length;
  const totalChanges = addedLines + removedLines;

  // --- PR size check ---
  if (totalChanges > VERY_LARGE_PR_THRESHOLD) {
    findings.push({
      category: 'organization',
      severity: 'error',
      description: `Very large PR with ${totalChanges} changed lines (${addedLines}+ / ${removedLines}-). Consider splitting into smaller PRs.`,
      file: null,
      suggestion: 'Break this PR into focused, reviewable chunks of under 500 lines each.',
    });
  } else if (totalChanges > LARGE_PR_THRESHOLD) {
    findings.push({
      category: 'organization',
      severity: 'warning',
      description: `Large PR with ${totalChanges} changed lines (${addedLines}+ / ${removedLines}-).`,
      file: null,
      suggestion: 'Consider whether this PR could be split into smaller, more focused changes.',
    });
  }

  // --- Test file presence check ---
  const changedFiles = diffLines
    .filter((l) => l.startsWith('diff --git'))
    .map((l) => {
      const match = l.match(/b\/(.+)$/);
      return match ? match[1] : null;
    })
    .filter(Boolean);

  const srcFiles = changedFiles.filter(
    (f) =>
      (f.endsWith('.js') || f.endsWith('.ts') || f.endsWith('.jsx') || f.endsWith('.tsx')) &&
      !f.includes('test') &&
      !f.includes('spec') &&
      !f.includes('__tests__')
  );
  const testFiles = changedFiles.filter(
    (f) => f.includes('test') || f.includes('spec') || f.includes('__tests__')
  );

  if (srcFiles.length > 0 && testFiles.length === 0) {
    findings.push({
      category: 'documentation',
      severity: 'warning',
      description: `PR modifies ${srcFiles.length} source file(s) but includes no test changes.`,
      file: null,
      suggestion: 'Add or update tests to cover the changes in this PR.',
    });
  }

  // --- Commit message format check ---
  const title = prData.title || '';
  const conventionalPattern = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\(.+\))?:\s/;
  if (!conventionalPattern.test(title)) {
    findings.push({
      category: 'formatting',
      severity: 'info',
      description: `PR title "${truncate(title, 80)}" does not follow conventional commit format.`,
      file: null,
      suggestion:
        'Use format: type(scope): description (e.g., "feat(auth): add OAuth2 support").',
    });
  }

  // --- TODO / FIXME / HACK comment check ---
  const todoPattern = /^\+.*\b(TODO|FIXME|HACK|XXX)\b/i;
  const todoLines = diffLines.filter((l) => todoPattern.test(l));
  if (todoLines.length > 0) {
    findings.push({
      category: 'documentation',
      severity: 'warning',
      description: `Found ${todoLines.length} new TODO/FIXME/HACK comment(s) in the diff.`,
      file: null,
      suggestion:
        'Ensure each TODO has a tracking issue. Avoid merging FIXME/HACK comments without a plan to address them.',
    });
  }

  // --- Console.log / debugger check ---
  const debugPattern = /^\+.*(console\.log|debugger)\b/;
  const debugLines = diffLines.filter((l) => debugPattern.test(l));
  if (debugLines.length > 0) {
    findings.push({
      category: 'anti-pattern',
      severity: 'warning',
      description: `Found ${debugLines.length} new console.log/debugger statement(s).`,
      file: null,
      suggestion: 'Remove debug statements before merging, or use a proper logging library.',
    });
  }

  return findings;
}

/**
 * Check a pull request against code standards using both heuristic and AI analysis.
 * @param {object} prData - Pull request metadata from the GitHub API.
 * @param {string} diff   - The unified diff string for the PR.
 * @returns {Promise<object>} Standards report with heuristic and AI findings.
 */
export async function checkStandards(prData, diff) {
  log.info(`Checking standards for PR #${prData.number}: ${prData.title}`);

  // Phase 1: Heuristic checks (fast, deterministic)
  const heuristicFindings = runHeuristicChecks(prData, diff);
  log.info(`Heuristic checks: ${heuristicFindings.length} finding(s)`);

  // Phase 2: AI analysis (deeper, context-aware)
  let aiFindings = { findings: [], overallScore: null, summary: '' };
  try {
    const prompt = `Check this pull request for code standards compliance.

**Title:** ${prData.title}
**Author:** ${prData.user.login}
**Description:**
${prData.body || '(no description provided)'}

**Diff:**
\`\`\`diff
${truncate(diff, 60000)}
\`\`\`

Provide your findings as JSON.`;

    const response = await askWithSystem(AI_STANDARDS_SYSTEM_PROMPT, prompt, { maxTokens: 4096 });
    aiFindings = JSON.parse(response);
    log.info(`AI analysis: ${aiFindings.findings.length} finding(s), score: ${aiFindings.overallScore}/10`);
  } catch (err) {
    log.error(`AI standards check failed: ${err.message}`);
    aiFindings.summary = 'AI analysis unavailable due to an error.';
  }

  // Combine results
  const allFindings = [...heuristicFindings, ...aiFindings.findings];
  const errorCount = allFindings.filter((f) => f.severity === 'error').length;
  const warningCount = allFindings.filter((f) => f.severity === 'warning').length;
  const infoCount = allFindings.filter((f) => f.severity === 'info').length;

  const report = {
    prNumber: prData.number,
    prTitle: prData.title,
    totalFindings: allFindings.length,
    counts: { errors: errorCount, warnings: warningCount, info: infoCount },
    heuristicFindings,
    aiFindings: aiFindings.findings,
    overallScore: aiFindings.overallScore,
    aiSummary: aiFindings.summary,
    pass: errorCount === 0,
  };

  log.info(
    `Standards report: ${errorCount} error(s), ${warningCount} warning(s), ${infoCount} info -- ${report.pass ? 'PASS' : 'FAIL'}`
  );

  return report;
}
