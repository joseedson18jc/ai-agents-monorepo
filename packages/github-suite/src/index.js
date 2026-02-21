#!/usr/bin/env node

import { Command } from 'commander';
import { createLogger } from '@agents/shared/logger';
import { loadConfig } from '@agents/shared/config';
import { summarize } from '@agents/shared/ai';
import { z } from 'zod';
import { getClient, getPullRequest, getPullRequestDiff, listOpenIssues, addComment, addLabels } from './github.js';
import { reviewPR } from './reviewer.js';
import { triageIssues } from './triager.js';
import { checkStandards } from './standards.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  GITHUB_TOKEN: z.string().min(1),
  GITHUB_OWNER: z.string().min(1),
  GITHUB_REPO: z.string().min(1),
  LOG_LEVEL: z.string().default('info'),
});

const log = createLogger('github-suite');

const program = new Command()
  .name('github-suite')
  .description('AI-powered GitHub automation: code review, issue triage, standards checks, and PR summaries')
  .version('1.0.0');

// ─── review <pr-number> ────────────────────────────────────────────────────────

program
  .command('review')
  .description('Run an AI code review on a pull request')
  .argument('<pr-number>', 'Pull request number', parseInt)
  .option('--post', 'Post the review as a PR comment (requires confirmation)')
  .action(async (prNumber, opts) => {
    const config = loadConfig(configSchema);
    getClient(config.GITHUB_TOKEN);

    try {
      const [prData, diff] = await Promise.all([
        getPullRequest(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
        getPullRequestDiff(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
      ]);

      const review = await reviewPR(prData, diff);

      // Display results to user
      console.log('\n' + '='.repeat(60));
      console.log(`  AI Code Review: PR #${prNumber} - ${prData.title}`);
      console.log('='.repeat(60));
      console.log(`\nRecommendation: ${review.approval.toUpperCase()}`);
      console.log(`Summary: ${review.summary}\n`);

      if (review.issues.length > 0) {
        console.log(`Issues found (${review.issues.length}):\n`);
        for (const issue of review.issues) {
          const location = issue.file ? `${issue.file}${issue.line ? ':' + issue.line : ''}` : '(general)';
          console.log(`  [${issue.severity.toUpperCase()}] ${location}`);
          console.log(`    ${issue.description}`);
          if (issue.suggestion) {
            console.log(`    Suggestion: ${issue.suggestion}`);
          }
          console.log();
        }
      } else {
        console.log('No issues found. Code looks good!\n');
      }

      // Human-in-the-loop: only post if --post flag AND user confirms
      if (opts.post) {
        const commentBody = formatReviewComment(review, prNumber);
        log.info('Posting review comment to PR...');
        await addComment(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber, commentBody);
        log.info('Review comment posted successfully');
      }
    } catch (err) {
      log.error(`Review failed: ${err.message}`);
      process.exit(1);
    }
  });

// ─── triage ─────────────────────────────────────────────────────────────────────

program
  .command('triage')
  .description('Classify and label open issues using AI')
  .option('--apply', 'Apply labels to issues (requires confirmation)')
  .action(async (opts) => {
    const config = loadConfig(configSchema);
    getClient(config.GITHUB_TOKEN);

    try {
      const issues = await listOpenIssues(config.GITHUB_OWNER, config.GITHUB_REPO);

      if (issues.length === 0) {
        log.info('No open issues to triage');
        return;
      }

      log.info(`Found ${issues.length} open issue(s)`);
      const classifications = await triageIssues(issues);

      // Display results to user
      console.log('\n' + '='.repeat(60));
      console.log('  AI Issue Triage Results');
      console.log('='.repeat(60) + '\n');

      for (const item of classifications) {
        console.log(`  #${item.issueNumber} => [${item.label.toUpperCase()}]`);
        console.log(`    Reason: ${item.reason}\n`);
      }

      console.log(`Total: ${classifications.length} issue(s) classified\n`);

      // Human-in-the-loop: only apply if --apply flag
      if (opts.apply) {
        log.info('Applying labels to issues...');
        let applied = 0;
        for (const item of classifications) {
          try {
            await addLabels(config.GITHUB_OWNER, config.GITHUB_REPO, item.issueNumber, [item.label]);
            applied++;
          } catch (err) {
            log.warn(`Failed to label issue #${item.issueNumber}: ${err.message}`);
          }
        }
        log.info(`Labels applied to ${applied}/${classifications.length} issue(s)`);
      }
    } catch (err) {
      log.error(`Triage failed: ${err.message}`);
      process.exit(1);
    }
  });

// ─── standards <pr-number> ──────────────────────────────────────────────────────

program
  .command('standards')
  .description('Check a pull request against code standards')
  .argument('<pr-number>', 'Pull request number', parseInt)
  .option('--post', 'Post the standards report as a PR comment')
  .action(async (prNumber, opts) => {
    const config = loadConfig(configSchema);
    getClient(config.GITHUB_TOKEN);

    try {
      const [prData, diff] = await Promise.all([
        getPullRequest(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
        getPullRequestDiff(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
      ]);

      const report = await checkStandards(prData, diff);

      // Display results to user
      console.log('\n' + '='.repeat(60));
      console.log(`  Standards Check: PR #${prNumber} - ${prData.title}`);
      console.log('='.repeat(60));
      console.log(`\nResult: ${report.pass ? 'PASS' : 'FAIL'}`);
      console.log(`Score: ${report.overallScore !== null ? report.overallScore + '/10' : 'N/A'}`);
      console.log(`Findings: ${report.counts.errors} error(s), ${report.counts.warnings} warning(s), ${report.counts.info} info\n`);

      if (report.aiSummary) {
        console.log(`AI Summary: ${report.aiSummary}\n`);
      }

      const allFindings = [...report.heuristicFindings, ...report.aiFindings];
      if (allFindings.length > 0) {
        console.log('Findings:\n');
        for (const finding of allFindings) {
          const file = finding.file || '(general)';
          console.log(`  [${finding.severity.toUpperCase()}] [${finding.category}] ${file}`);
          console.log(`    ${finding.description}`);
          if (finding.suggestion) {
            console.log(`    Suggestion: ${finding.suggestion}`);
          }
          console.log();
        }
      }

      // Human-in-the-loop: only post if --post flag
      if (opts.post) {
        const commentBody = formatStandardsComment(report);
        log.info('Posting standards report to PR...');
        await addComment(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber, commentBody);
        log.info('Standards report posted successfully');
      }

      if (!report.pass) {
        process.exit(1);
      }
    } catch (err) {
      log.error(`Standards check failed: ${err.message}`);
      process.exit(1);
    }
  });

// ─── summary <pr-number> ────────────────────────────────────────────────────────

program
  .command('summary')
  .description('Generate an AI summary of a pull request')
  .argument('<pr-number>', 'Pull request number', parseInt)
  .option('--post', 'Post the summary as a PR comment')
  .action(async (prNumber, opts) => {
    const config = loadConfig(configSchema);
    getClient(config.GITHUB_TOKEN);

    try {
      const [prData, diff] = await Promise.all([
        getPullRequest(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
        getPullRequestDiff(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber),
      ]);

      const prContent = `Pull Request #${prNumber}: ${prData.title}
Author: ${prData.user.login}
Description: ${prData.body || '(no description)'}

Diff:
${diff}`;

      log.info(`Generating summary for PR #${prNumber}...`);
      const summaryText = await summarize(prContent, { maxLength: 2000 });

      // Display results to user
      console.log('\n' + '='.repeat(60));
      console.log(`  PR Summary: #${prNumber} - ${prData.title}`);
      console.log('='.repeat(60));
      console.log(`\nAuthor: ${prData.user.login}`);
      console.log(`Branch: ${prData.head.ref} => ${prData.base.ref}`);
      console.log(`Changed files: ${prData.changed_files}`);
      console.log(`Additions: +${prData.additions} / Deletions: -${prData.deletions}\n`);
      console.log('Summary:');
      console.log(summaryText);
      console.log();

      // Human-in-the-loop: only post if --post flag
      if (opts.post) {
        const commentBody = `## AI-Generated PR Summary\n\n${summaryText}\n\n---\n*Generated by github-suite*`;
        log.info('Posting summary to PR...');
        await addComment(config.GITHUB_OWNER, config.GITHUB_REPO, prNumber, commentBody);
        log.info('Summary posted successfully');
      }
    } catch (err) {
      log.error(`Summary generation failed: ${err.message}`);
      process.exit(1);
    }
  });

// ─── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Format an AI review into a GitHub Markdown comment.
 */
function formatReviewComment(review, prNumber) {
  const severityEmoji = { critical: 'X', warning: '!', suggestion: 'i' };
  let body = `## AI Code Review for PR #${prNumber}\n\n`;
  body += `**Recommendation:** ${review.approval.toUpperCase()}\n\n`;
  body += `**Summary:** ${review.summary}\n\n`;

  if (review.issues.length > 0) {
    body += `### Issues (${review.issues.length})\n\n`;
    for (const issue of review.issues) {
      const marker = severityEmoji[issue.severity] || '-';
      const location = issue.file ? `\`${issue.file}${issue.line ? ':' + issue.line : ''}\`` : '(general)';
      body += `- **[${marker}] ${issue.severity.toUpperCase()}** ${location}: ${issue.description}\n`;
      if (issue.suggestion) {
        body += `  - *Suggestion:* ${issue.suggestion}\n`;
      }
    }
  } else {
    body += 'No issues found.\n';
  }

  body += '\n---\n*Generated by github-suite*';
  return body;
}

/**
 * Format a standards report into a GitHub Markdown comment.
 */
function formatStandardsComment(report) {
  let body = `## Standards Check: ${report.pass ? 'PASS' : 'FAIL'}\n\n`;
  if (report.overallScore !== null) {
    body += `**Score:** ${report.overallScore}/10\n\n`;
  }
  body += `**Findings:** ${report.counts.errors} error(s), ${report.counts.warnings} warning(s), ${report.counts.info} info\n\n`;

  if (report.aiSummary) {
    body += `**AI Summary:** ${report.aiSummary}\n\n`;
  }

  const allFindings = [...report.heuristicFindings, ...report.aiFindings];
  if (allFindings.length > 0) {
    body += '### Findings\n\n';
    for (const finding of allFindings) {
      const file = finding.file ? `\`${finding.file}\`` : '(general)';
      body += `- **[${finding.severity.toUpperCase()}]** [${finding.category}] ${file}: ${finding.description}\n`;
      if (finding.suggestion) {
        body += `  - *Suggestion:* ${finding.suggestion}\n`;
      }
    }
  }

  body += '\n---\n*Generated by github-suite*';
  return body;
}

program.parse();
