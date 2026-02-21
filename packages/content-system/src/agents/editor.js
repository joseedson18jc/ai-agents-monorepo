import { askWithSystem } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('agent:editor');

export async function edit(draft, audience = 'general') {
  log.info(`Editing draft for ${audience} audience`);

  return askWithSystem(
    `You are a professional editor. Review and improve the following draft.

Your editing checklist:
- Fix grammar, spelling, and punctuation
- Improve clarity and flow
- Ensure consistent tone appropriate for a ${audience} audience
- Strengthen weak transitions
- Remove redundancy
- Verify logical structure
- Improve the opening hook and closing

Return the improved version of the content only. Do not add editorial comments.`,
    `Edit and improve this draft:\n\n${draft}`
  );
}
