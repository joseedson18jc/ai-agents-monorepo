import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('vulnscan');

export async function checkVulnerabilities(host, openPorts) {
  log.info(`Analyzing ${openPorts.length} open ports for vulnerabilities`);

  const portInfo = openPorts
    .map((p) => `Port ${p.port} (${p.service || 'unknown'})`)
    .join(', ');

  return askJSON(
    `You are a security analyst. Based on the following open ports on host "${host}", identify potential security concerns and vulnerabilities.

Open ports: ${portInfo}

For each concern, evaluate:
1. Is the service expected to be publicly accessible?
2. Are there common misconfigurations for this service?
3. What are the security implications?

Return a JSON array of vulnerability findings:
[{
  "port": number,
  "severity": "critical" | "high" | "medium" | "low" | "info",
  "description": "brief description of the concern",
  "recommendation": "how to remediate"
}]

Focus on practical, actionable findings. Common concerns:
- Database ports (3306, 5432, 27017, 6379) should never be publicly accessible
- FTP (21) is insecure — recommend SFTP
- HTTP (80) without HTTPS redirect
- SSH (22) should use key-only auth
- Administrative ports exposed to the internet`
  );
}
