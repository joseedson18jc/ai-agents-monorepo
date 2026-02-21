import { google } from 'googleapis';
import { sanitizeHtml, truncate } from '@agents/shared/utils';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('email-mail');

function getGmail(auth) {
  return google.gmail({ version: 'v1', auth });
}

export async function listUnread(auth, maxResults = 10) {
  const gmail = getGmail(auth);
  try {
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread',
      maxResults,
    });
    const messages = res.data.messages || [];
    log.info(`Found ${messages.length} unread messages`);

    const threads = new Map();
    for (const msg of messages) {
      const full = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
        format: 'full',
      });
      const threadId = full.data.threadId;
      if (!threads.has(threadId)) {
        threads.set(threadId, []);
      }
      threads.get(threadId).push(full.data);
    }

    return Array.from(threads.entries()).map(([threadId, msgs]) => ({
      threadId,
      messages: msgs.map(formatMessage),
    }));
  } catch (err) {
    log.error(`Failed to list unread messages: ${err.message}`);
    throw err;
  }
}

export async function getThread(auth, threadId) {
  const gmail = getGmail(auth);
  try {
    const res = await gmail.users.threads.get({
      userId: 'me',
      id: threadId,
      format: 'full',
    });
    return {
      threadId: res.data.id,
      messages: (res.data.messages || []).map(formatMessage),
    };
  } catch (err) {
    log.error(`Failed to get thread ${threadId}: ${err.message}`);
    throw err;
  }
}

export function getMessageBody(message) {
  const payload = message.payload || message;

  if (payload.body?.data) {
    return decodeBase64(payload.body.data);
  }

  const parts = payload.parts || [];
  const textPart = parts.find((p) => p.mimeType === 'text/plain');
  if (textPart?.body?.data) {
    return decodeBase64(textPart.body.data);
  }

  const htmlPart = parts.find((p) => p.mimeType === 'text/html');
  if (htmlPart?.body?.data) {
    return sanitizeHtml(decodeBase64(htmlPart.body.data));
  }

  // Recurse into nested multipart
  for (const part of parts) {
    if (part.parts) {
      const nested = getMessageBody(part);
      if (nested) return nested;
    }
  }

  return '';
}

function formatMessage(msg) {
  const headers = msg.payload?.headers || [];
  const getHeader = (name) =>
    headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

  return {
    id: msg.id,
    threadId: msg.threadId,
    from: getHeader('From'),
    to: getHeader('To'),
    subject: getHeader('Subject'),
    date: getHeader('Date'),
    snippet: msg.snippet || '',
    body: truncate(getMessageBody(msg), 2000),
  };
}

function decodeBase64(data) {
  return Buffer.from(data, 'base64url').toString('utf-8');
}
