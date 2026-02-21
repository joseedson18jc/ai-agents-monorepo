import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';
import { getFollowUps as getStaleClients } from './store.js';

const log = createLogger('followup');

export async function checkFollowUps(db) {
  const staleClients = getStaleClients(db);

  if (staleClients.length === 0) return [];

  log.info(`Found ${staleClients.length} clients needing follow-up`);

  const clientSummary = staleClients
    .map((c) => `- ${c.name} (last contact: ${c.last_interaction || 'never'}, notes: ${c.notes || 'none'})`)
    .join('\n');

  const suggestions = await askJSON(
    `You are a business relationship manager. These clients haven't been contacted recently and may need follow-up.

Clients:
${clientSummary}

For each client, suggest a follow-up action. Return a JSON array:
[{"clientName": "...", "priority": "high|medium|low", "suggestion": "...", "channel": "email|call|meeting"}]

Prioritize clients based on how long since last contact and any notes about their situation.`
  );

  return suggestions;
}
