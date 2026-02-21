import si from 'systeminformation';
import { NodeSSH } from 'node-ssh';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('monitor');

export async function collectLocalMetrics() {
  log.debug('Collecting local metrics');

  const [cpu, mem, disk, load, time, processes] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.fsSize(),
    si.currentLoad(),
    si.time(),
    si.processes(),
  ]);

  const primaryDisk = disk[0] || { use: 0 };

  return {
    cpu: cpu.currentLoad,
    memTotal: mem.total,
    memUsed: mem.used,
    memUsedPercent: (mem.used / mem.total) * 100,
    diskUsedPercent: primaryDisk.use,
    loadAvg: [load.avgLoad.toFixed(2)],
    uptime: time.uptime,
    processCount: processes.all,
    timestamp: new Date().toISOString(),
  };
}

export async function collectRemoteMetrics(config) {
  log.debug(`Collecting remote metrics from ${config.SSH_HOST}`);

  const ssh = new NodeSSH();
  await ssh.connect({
    host: config.SSH_HOST,
    username: config.SSH_USER,
    privateKeyPath: config.SSH_KEY_PATH,
  });

  const commands = {
    cpu: "top -bn1 | grep 'Cpu(s)' | awk '{print $2}'",
    mem: "free -m | awk 'NR==2{printf \"%s %s %.1f\", $3,$2,$3*100/$2}'",
    disk: "df -h / | awk 'NR==2{print $5}' | tr -d '%'",
    load: 'cat /proc/loadavg',
    uptime: "cat /proc/uptime | awk '{print $1}'",
    processes: 'ps aux | wc -l',
  };

  const results = {};
  for (const [key, cmd] of Object.entries(commands)) {
    const result = await ssh.execCommand(cmd);
    results[key] = result.stdout.trim();
  }

  ssh.dispose();

  const memParts = results.mem.split(' ');
  const loadParts = results.load.split(' ');

  return {
    cpu: parseFloat(results.cpu) || 0,
    memUsed: parseInt(memParts[0], 10) * 1024 * 1024,
    memTotal: parseInt(memParts[1], 10) * 1024 * 1024,
    memUsedPercent: parseFloat(memParts[2]) || 0,
    diskUsedPercent: parseFloat(results.disk) || 0,
    loadAvg: loadParts.slice(0, 3),
    uptime: parseFloat(results.uptime) || 0,
    processCount: parseInt(results.processes, 10) || 0,
    timestamp: new Date().toISOString(),
  };
}
