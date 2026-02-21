import { resolve } from 'path';
import { openDb, createTable, insert, query } from '@agents/shared/db';

const DB_PATH = resolve('data', 'incidents.sqlite');

let db = null;

function getDb() {
  if (!db) {
    db = openDb(DB_PATH);
    createTable(db, 'incidents', {
      id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
      playbook: 'TEXT NOT NULL',
      success: 'INTEGER NOT NULL',
      output: 'TEXT',
      timestamp: "TEXT DEFAULT (datetime('now'))",
    });
  }
  return db;
}

export function logIncident(playbook, result) {
  const database = getDb();
  insert(database, 'incidents', {
    playbook,
    success: result.success ? 1 : 0,
    output: result.output || '',
  });
}

export function getRecentIncidents(limit = 20) {
  const database = getDb();
  return query(
    database,
    'SELECT playbook, success, output, timestamp FROM incidents ORDER BY timestamp DESC LIMIT ?',
    [limit]
  );
}

export function getIncidentStats() {
  const database = getDb();
  return query(
    database,
    `SELECT playbook,
            COUNT(*) as total,
            SUM(success) as successes,
            MAX(timestamp) as last_run
     FROM incidents
     GROUP BY playbook
     ORDER BY total DESC`
  );
}
