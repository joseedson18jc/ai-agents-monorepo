import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('detector');

// Threshold-based checks
const THRESHOLDS = {
  cpu: { warning: 80, critical: 95 },
  memory: { warning: 85, critical: 95 },
  disk: { warning: 85, critical: 95 },
};

export async function analyzeMetrics(metrics) {
  const issues = [];

  // Heuristic checks first
  if (metrics.cpu > THRESHOLDS.cpu.critical) {
    issues.push({ severity: 'CRITICAL', description: `CPU at ${metrics.cpu.toFixed(1)}%`, playbook: 'high-cpu' });
  } else if (metrics.cpu > THRESHOLDS.cpu.warning) {
    issues.push({ severity: 'WARNING', description: `CPU at ${metrics.cpu.toFixed(1)}%`, playbook: 'high-cpu' });
  }

  if (metrics.memUsedPercent > THRESHOLDS.memory.critical) {
    issues.push({ severity: 'CRITICAL', description: `Memory at ${metrics.memUsedPercent.toFixed(1)}%`, playbook: 'high-memory' });
  } else if (metrics.memUsedPercent > THRESHOLDS.memory.warning) {
    issues.push({ severity: 'WARNING', description: `Memory at ${metrics.memUsedPercent.toFixed(1)}%`, playbook: 'high-memory' });
  }

  if (metrics.diskUsedPercent > THRESHOLDS.disk.critical) {
    issues.push({ severity: 'CRITICAL', description: `Disk at ${metrics.diskUsedPercent.toFixed(1)}%`, playbook: 'high-disk' });
  } else if (metrics.diskUsedPercent > THRESHOLDS.disk.warning) {
    issues.push({ severity: 'WARNING', description: `Disk at ${metrics.diskUsedPercent.toFixed(1)}%`, playbook: 'high-disk' });
  }

  // AI analysis for deeper insights if issues detected
  if (issues.length > 0) {
    try {
      const aiAnalysis = await askJSON(
        `Analyze these server metrics and suggest additional concerns or root causes:

Metrics:
- CPU: ${metrics.cpu.toFixed(1)}%
- Memory: ${metrics.memUsedPercent.toFixed(1)}%
- Disk: ${metrics.diskUsedPercent.toFixed(1)}%
- Load: ${metrics.loadAvg}
- Processes: ${metrics.processCount}
- Uptime: ${(metrics.uptime / 3600).toFixed(1)} hours

Detected issues: ${issues.map((i) => i.description).join(', ')}

Return a JSON object: {"additionalConcerns": [string], "possibleCauses": [string], "priority": "low"|"medium"|"high"|"critical"}`
      );
      return { issues, analysis: aiAnalysis };
    } catch (err) {
      log.warn(`AI analysis failed: ${err.message}`);
    }
  }

  return { issues, analysis: null };
}
