import cron from 'node-cron';
import { createLogger } from '@agents/shared/logger';
import { collectLocalMetrics, collectRemoteMetrics } from './monitor.js';
import { analyzeMetrics } from './detector.js';
import { executePlaybook } from './healer.js';
import { logIncident } from './learner.js';

const log = createLogger('scheduler');

export function startMonitoring(config, intervalMinutes = 5, remote = false) {
  const cronExpr = `*/${intervalMinutes} * * * *`;
  log.info(`Starting monitoring every ${intervalMinutes} minutes (${remote ? 'remote' : 'local'})`);

  cron.schedule(cronExpr, async () => {
    try {
      const metrics = remote
        ? await collectRemoteMetrics(config)
        : await collectLocalMetrics();

      const { issues, analysis } = await analyzeMetrics(metrics);

      if (issues.length === 0) {
        log.debug('Health check passed');
        return;
      }

      log.warn(`${issues.length} issue(s) detected`);
      issues.forEach((issue) => log.warn(`[${issue.severity}] ${issue.description}`));

      // Auto-heal only safe playbooks for non-critical issues
      const safePlaybooks = ['rotate-logs', 'high-disk'];
      for (const issue of issues) {
        if (issue.playbook && safePlaybooks.includes(issue.playbook)) {
          log.info(`Auto-healing: ${issue.playbook}`);
          const result = await executePlaybook(issue.playbook, config, remote);
          logIncident(issue.playbook, result);
        } else if (issue.playbook) {
          log.warn(`Manual intervention needed: ${issue.playbook} (run: selfheal heal ${issue.playbook})`);
        }
      }
    } catch (err) {
      log.error(`Monitoring check failed: ${err.message}`);
    }
  });

  log.info('Monitoring active. Press Ctrl+C to stop.');
}
