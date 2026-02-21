import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import { formatDate } from '@agents/shared/utils';
import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('reporter');

export async function generateReport(domain, subdomains, scanResults, outputPath) {
  mkdirSync(dirname(outputPath), { recursive: true });

  const date = formatDate();

  let report = `# OSINT Report: ${domain}\n`;
  report += `**Generated:** ${date}\n`;
  report += `**Disclaimer:** This report is for authorized security testing only.\n\n`;

  // Subdomain summary
  report += `## Subdomain Enumeration\n\n`;
  report += `Found **${subdomains.length}** subdomains:\n\n`;
  report += `| Hostname | IP | Source |\n|---|---|---|\n`;
  subdomains.forEach((s) => {
    report += `| ${s.hostname} | ${s.ip || 'unresolved'} | ${s.source} |\n`;
  });
  report += '\n';

  // Port scan results
  report += `## Port Scan Results\n\n`;
  for (const result of scanResults) {
    if (result.ports.length === 0) continue;
    report += `### ${result.subdomain.hostname} (${result.subdomain.ip})\n\n`;
    report += `| Port | Service | Status |\n|---|---|---|\n`;
    result.ports.forEach((p) => {
      report += `| ${p.port} | ${p.service || 'unknown'} | OPEN |\n`;
    });
    report += '\n';
  }

  // AI-generated executive summary
  const summary = await askWithSystem(
    'You are a cybersecurity analyst writing an executive summary for a security assessment.',
    `Write a brief executive summary for this OSINT scan of ${domain}:
- ${subdomains.length} subdomains found
- ${scanResults.length} hosts scanned
- ${scanResults.reduce((sum, r) => sum + r.ports.length, 0)} total open ports

Key findings to summarize and provide recommendations.`
  );

  report = report.replace(
    '## Subdomain Enumeration',
    `## Executive Summary\n\n${summary}\n\n## Subdomain Enumeration`
  );

  writeFileSync(outputPath, report, 'utf-8');
  log.info(`Report saved: ${outputPath}`);
  return outputPath;
}
