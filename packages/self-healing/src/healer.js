import { NodeSSH } from 'node-ssh';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('healer');

const PLAYBOOKS = [
  {
    name: 'high-cpu',
    description: 'Identify and optionally restart top CPU-consuming processes',
    steps: ['List top CPU processes', 'Log findings', 'Suggest restart if safe'],
    commands: [
      'ps aux --sort=-%cpu | head -10',
    ],
  },
  {
    name: 'high-memory',
    description: 'Clear caches and identify memory-hungry processes',
    steps: ['Drop filesystem caches', 'List top memory processes'],
    commands: [
      'sync && echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || echo "Cache clear requires root"',
      'ps aux --sort=-%mem | head -10',
    ],
  },
  {
    name: 'high-disk',
    description: 'Clean up disk space by removing old logs and temp files',
    steps: ['Find large log files', 'Clean old journal logs', 'Clean temp files'],
    commands: [
      'find /var/log -type f -name "*.gz" -mtime +30 -exec ls -lh {} \\;',
      'journalctl --vacuum-time=7d 2>/dev/null || echo "journalctl not available"',
      'find /tmp -type f -mtime +7 -delete 2>/dev/null; echo "Cleaned /tmp"',
    ],
  },
  {
    name: 'restart-service',
    description: 'Restart a systemd service',
    steps: ['Check service status', 'Restart service', 'Verify status'],
    commands: [
      'systemctl status {service}',
      'systemctl restart {service}',
      'systemctl status {service}',
    ],
  },
  {
    name: 'rotate-logs',
    description: 'Force log rotation',
    steps: ['Run logrotate'],
    commands: [
      'logrotate -f /etc/logrotate.conf 2>/dev/null || echo "logrotate not available"',
    ],
  },
];

export function listPlaybooks() {
  return PLAYBOOKS;
}

export async function executePlaybook(name, config, remote = false) {
  const playbook = PLAYBOOKS.find((p) => p.name === name);
  if (!playbook) {
    return { success: false, output: `Unknown playbook: ${name}` };
  }

  log.info(`Executing playbook: ${playbook.name} (${remote ? 'remote' : 'local'})`);

  const outputs = [];

  if (remote) {
    const ssh = new NodeSSH();
    try {
      await ssh.connect({
        host: config.SSH_HOST,
        username: config.SSH_USER,
        privateKeyPath: config.SSH_KEY_PATH,
      });

      for (const cmd of playbook.commands) {
        log.debug(`Running: ${cmd}`);
        const result = await ssh.execCommand(cmd);
        outputs.push(`$ ${cmd}\n${result.stdout || result.stderr}`);
      }

      ssh.dispose();
    } catch (err) {
      return { success: false, output: `SSH error: ${err.message}` };
    }
  } else {
    const { execSync } = await import('child_process');
    for (const cmd of playbook.commands) {
      try {
        log.debug(`Running: ${cmd}`);
        const result = execSync(cmd, { encoding: 'utf-8', timeout: 30000 });
        outputs.push(`$ ${cmd}\n${result}`);
      } catch (err) {
        outputs.push(`$ ${cmd}\nError: ${err.message}`);
      }
    }
  }

  return { success: true, output: outputs.join('\n\n') };
}
