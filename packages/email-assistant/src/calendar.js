import { google } from 'googleapis';
import { createLogger } from '@agents/shared/logger';

const log = createLogger('email-calendar');

function getCalendar(auth) {
  return google.calendar({ version: 'v3', auth });
}

export async function listEvents(auth, days = 7) {
  const calendar = getCalendar(auth);
  const now = new Date();
  const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  try {
    const res = await calendar.events.list({
      calendarId: 'primary',
      timeMin: now.toISOString(),
      timeMax: future.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 50,
    });

    const events = (res.data.items || []).map((e) => ({
      id: e.id,
      summary: e.summary || '(No title)',
      start: e.start?.dateTime || e.start?.date,
      end: e.end?.dateTime || e.end?.date,
      location: e.location || '',
      description: e.description || '',
      attendees: (e.attendees || []).map((a) => a.email),
    }));

    log.info(`Found ${events.length} events in the next ${days} days`);
    return events;
  } catch (err) {
    log.error(`Failed to list calendar events: ${err.message}`);
    throw err;
  }
}

export async function createEvent(auth, eventData) {
  const calendar = getCalendar(auth);
  try {
    const res = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary: eventData.title,
        description: eventData.description || '',
        location: eventData.location || '',
        start: {
          dateTime: eventData.start,
          timeZone: eventData.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        end: {
          dateTime: eventData.end,
          timeZone: eventData.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        attendees: (eventData.attendees || []).map((email) => ({ email })),
      },
    });

    log.info(`Event created: ${res.data.htmlLink}`);
    return {
      id: res.data.id,
      summary: res.data.summary,
      htmlLink: res.data.htmlLink,
    };
  } catch (err) {
    log.error(`Failed to create event: ${err.message}`);
    throw err;
  }
}
