import { askJSON } from '@agents/shared/ai';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('dataentry');

export async function extractData(text) {
  log.info(`Extracting structured data from ${text.length} chars`);

  return askJSON(
    `Extract structured business data from the following text. Identify all relevant entities and their attributes.

Text:
${text}

Return a JSON object with these possible fields (include only what's found):
- "clients": [{"name": "...", "email": "...", "phone": "...", "company": "..."}]
- "invoiceItems": [{"description": "...", "quantity": 1, "rate": 0, "amount": 0}]
- "dates": [{"description": "...", "date": "YYYY-MM-DD"}]
- "tasks": [{"description": "...", "assignee": "...", "deadline": "...", "priority": "high|medium|low"}]
- "contacts": [{"name": "...", "role": "...", "email": "...", "phone": "..."}]
- "amounts": [{"description": "...", "amount": 0, "currency": "USD"}]

Only include fields that have data.`
  );
}
