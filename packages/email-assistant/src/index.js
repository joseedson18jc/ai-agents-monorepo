#!/usr/bin/env node

import { Command } from 'commander';
import { createInterface } from 'readline';
import { z } from 'zod';
import { loadConfig } from '@agents/shared/config';
import { createLogger } from '@agents/shared/logger';
import { formatDate } from '@agents/shared/utils';
import { getAuthUrl, handleCallback, getAuthClient } from './auth.js';
import { listUnread, getThread } from './mail.js';
import { listEvents, createEvent } from './calendar.js';
import { summarizeInbox, draftReply, suggestEvent } from './assistant.js';

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.string().url(),
});

const log = createLogger('email-assistant');

function getConfig() {
  return loadConfig(configSchema);
}

function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`${question} (y/n): `, (answer) => {
      rl.close();
      resolve(answer.toLowerCase().startsWith('y'));
    });
  });
}

const program = new Command()
  .name('email-assistant')
  .description('AI-powered Email & Calendar Assistant')
  .version('1.0.0');

// --- auth command ---
program
  .command('auth')
  .description('Authorize with Google OAuth2')
  .action(async () => {
    try {
      const config = getConfig();
      const url = getAuthUrl(config);
      console.log('\nOpen this URL in your browser to authorize:\n');
      console.log(url);
      console.log();

      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const code = await new Promise((resolve) => {
        rl.question('Paste the authorization code here: ', (answer) => {
          rl.close();
          resolve(answer.trim());
        });
      });

      await handleCallback(config, code);
      console.log('\nAuthorization successful! You can now use other commands.');
    } catch (err) {
      log.error(`Auth failed: ${err.message}`);
      process.exit(1);
    }
  });

// --- inbox command ---
program
  .command('inbox')
  .description('Summarize unread emails')
  .option('-n, --max <number>', 'Maximum unread messages to fetch', '15')
  .action(async (opts) => {
    try {
      const auth = await getAuthClient(getConfig());
      const threads = await listUnread(auth, parseInt(opts.max, 10));

      if (threads.length === 0) {
        console.log('\nNo unread messages. Inbox zero!');
        return;
      }

      console.log(`\nFound ${threads.length} unread threads. Summarizing...\n`);
      const summary = await summarizeInbox(threads);
      console.log(summary);
    } catch (err) {
      log.error(`Inbox command failed: ${err.message}`);
      process.exit(1);
    }
  });

// --- draft command ---
program
  .command('draft <thread-id>')
  .description('Draft a reply to an email thread')
  .action(async (threadId) => {
    try {
      const auth = await getAuthClient(getConfig());
      const thread = await getThread(auth, threadId);

      if (thread.messages.length === 0) {
        console.log('\nThread not found or has no messages.');
        return;
      }

      const latest = thread.messages[thread.messages.length - 1];
      console.log(`\nThread: ${latest.subject}`);
      console.log(`From: ${latest.from}`);
      console.log(`Messages: ${thread.messages.length}\n`);

      console.log('Generating draft reply...\n');
      const draft = await draftReply(thread);
      console.log('--- Draft Reply ---\n');
      console.log(draft);
      console.log('\n--- End Draft ---\n');

      const ok = await confirm('Create this draft in Gmail?');
      if (ok) {
        const { google } = await import('googleapis');
        const gmail = google.gmail({ version: 'v1', auth });
        const raw = Buffer.from(
          [
            `To: ${latest.from}`,
            `Subject: Re: ${latest.subject}`,
            `In-Reply-To: ${latest.id}`,
            `References: ${latest.id}`,
            '',
            draft,
          ].join('\r\n'),
        ).toString('base64url');

        await gmail.users.drafts.create({
          userId: 'me',
          requestBody: {
            message: { raw, threadId },
          },
        });
        console.log('Draft created in Gmail.');
      } else {
        console.log('Draft discarded.');
      }
    } catch (err) {
      log.error(`Draft command failed: ${err.message}`);
      process.exit(1);
    }
  });

// --- events command ---
program
  .command('events')
  .description('List upcoming calendar events')
  .option('-d, --days <number>', 'Number of days to look ahead', '7')
  .action(async (opts) => {
    try {
      const auth = await getAuthClient(getConfig());
      const days = parseInt(opts.days, 10);
      const events = await listEvents(auth, days);

      if (events.length === 0) {
        console.log(`\nNo events in the next ${days} days.`);
        return;
      }

      console.log(`\nUpcoming events (next ${days} days):\n`);
      for (const event of events) {
        const start = event.start?.includes('T')
          ? new Date(event.start).toLocaleString()
          : event.start;
        const end = event.end?.includes('T')
          ? new Date(event.end).toLocaleString()
          : event.end;
        console.log(`  ${start} - ${end}`);
        console.log(`  ${event.summary}`);
        if (event.location) console.log(`  Location: ${event.location}`);
        if (event.attendees.length > 0)
          console.log(`  Attendees: ${event.attendees.join(', ')}`);
        console.log();
      }
    } catch (err) {
      log.error(`Events command failed: ${err.message}`);
      process.exit(1);
    }
  });

// --- schedule command ---
program
  .command('schedule <description>')
  .description('Suggest and create a calendar event from a description')
  .action(async (description) => {
    try {
      const auth = await getAuthClient(getConfig());

      console.log('\nAnalyzing your request...\n');
      const suggestion = await suggestEvent(description);

      const startStr = new Date(suggestion.start).toLocaleString();
      const endStr = new Date(suggestion.end).toLocaleString();

      console.log('--- Suggested Event ---\n');
      console.log(`  Title:       ${suggestion.title}`);
      console.log(`  Start:       ${startStr}`);
      console.log(`  End:         ${endStr}`);
      console.log(`  Description: ${suggestion.description || '(none)'}`);
      console.log('\n--- End Suggestion ---\n');

      const ok = await confirm('Create this event on your calendar?');
      if (ok) {
        const result = await createEvent(auth, suggestion);
        console.log(`Event created! View it at: ${result.htmlLink}`);
      } else {
        console.log('Event not created.');
      }
    } catch (err) {
      log.error(`Schedule command failed: ${err.message}`);
      process.exit(1);
    }
  });

program.parse();
