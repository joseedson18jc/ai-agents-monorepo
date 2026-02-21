import { askWithSystem, askJSON } from '@agents/shared/ai';
import { truncate } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('email-assistant');

const SYSTEM_PROMPT = `You are a professional email and calendar assistant. You help the user manage their inbox efficiently and schedule events. Be concise, professional, and helpful. When drafting emails, match the tone and formality of the conversation.`;

export async function summarizeInbox(threads) {
  log.info(`Summarizing ${threads.length} threads`);

  const threadSummaries = threads.map((t) => {
    const latest = t.messages[t.messages.length - 1];
    return [
      `Thread: ${t.threadId}`,
      `Subject: ${latest.subject}`,
      `From: ${latest.from}`,
      `Date: ${latest.date}`,
      `Messages: ${t.messages.length}`,
      `Preview: ${truncate(latest.snippet, 150)}`,
    ].join('\n');
  });

  const prompt = `Summarize these unread email threads in a concise markdown format. Group by priority (urgent, important, low priority). For each thread include the subject, sender, and a one-line summary of what action (if any) is needed.

Threads:
${threadSummaries.join('\n\n---\n\n')}`;

  return askWithSystem(SYSTEM_PROMPT, prompt);
}

export async function draftReply(thread) {
  log.info(`Drafting reply for thread ${thread.threadId}`);

  const conversation = thread.messages
    .map(
      (m) =>
        `From: ${m.from}\nDate: ${m.date}\nSubject: ${m.subject}\n\n${truncate(m.body, 1000)}`,
    )
    .join('\n\n---\n\n');

  const prompt = `Based on this email thread, draft a professional reply to the most recent message. The reply should be helpful, concise, and match the tone of the conversation.

Email thread:
${conversation}

Return only the email body text, no subject line or headers.`;

  return askWithSystem(SYSTEM_PROMPT, prompt);
}

export async function suggestEvent(description) {
  log.info(`Suggesting event for: ${truncate(description, 80)}`);

  const now = new Date().toISOString();
  const prompt = `Based on this description, suggest a calendar event. Current time: ${now}

Description: ${description}

Return a JSON object with these fields:
- title: string (concise event title)
- start: string (ISO 8601 datetime)
- end: string (ISO 8601 datetime)
- description: string (brief event description)

If the description is vague about timing, suggest a reasonable time during business hours in the near future.`;

  return askJSON(prompt);
}
