import { createConnection } from 'net';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('portscan');

const KNOWN_SERVICES = {
  21: 'FTP',
  22: 'SSH',
  25: 'SMTP',
  53: 'DNS',
  80: 'HTTP',
  110: 'POP3',
  143: 'IMAP',
  443: 'HTTPS',
  993: 'IMAPS',
  995: 'POP3S',
  3306: 'MySQL',
  5432: 'PostgreSQL',
  6379: 'Redis',
  8080: 'HTTP-Alt',
  8443: 'HTTPS-Alt',
  27017: 'MongoDB',
};

export async function scanPorts(host, portSpec, timeout = 2000) {
  const ports = parsePorts(portSpec);
  log.info(`Scanning ${ports.length} ports on ${host}`);

  const results = await Promise.all(
    ports.map((port) => checkPort(host, port, timeout))
  );

  return results;
}

function parsePorts(spec) {
  if (typeof spec === 'string') {
    const ports = [];
    spec.split(',').forEach((part) => {
      part = part.trim();
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        for (let i = start; i <= end; i++) ports.push(i);
      } else {
        ports.push(parseInt(part, 10));
      }
    });
    return ports.filter((p) => p > 0 && p <= 65535);
  }
  return spec;
}

function checkPort(host, port, timeout) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port, timeout });

    socket.on('connect', () => {
      socket.destroy();
      resolve({
        port,
        open: true,
        service: KNOWN_SERVICES[port] || null,
      });
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ port, open: false, service: null });
    });

    socket.on('error', () => {
      socket.destroy();
      resolve({ port, open: false, service: null });
    });
  });
}
