import { resolve } from 'path';
import { openDb, createTable, insert, query, queryOne, run } from '@agents/shared/db';

const DB_PATH = resolve('data', 'content.sqlite');

export function initQueue() {
  const db = openDb(DB_PATH);
  createTable(db, 'tasks', {
    id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    topic: 'TEXT NOT NULL',
    content_type: 'TEXT NOT NULL',
    audience: 'TEXT',
    stage: 'TEXT DEFAULT "pending"',
    result: 'TEXT',
    error: 'TEXT',
    created_at: "TEXT DEFAULT (datetime('now'))",
    updated_at: "TEXT DEFAULT (datetime('now'))",
  });
  return db;
}

export function addTask(db, data) {
  const result = insert(db, 'tasks', data);
  return result.lastInsertRowid;
}

export function getTask(db, id) {
  return queryOne(db, 'SELECT * FROM tasks WHERE id = ?', [id]);
}

export function updateTask(db, id, updates) {
  const sets = Object.keys(updates)
    .map((k) => `${k} = ?`)
    .join(', ');
  const values = Object.values(updates);
  run(db, `UPDATE tasks SET ${sets}, updated_at = datetime('now') WHERE id = ?`, [...values, id]);
}

export function getQueueStats(db) {
  const rows = query(db, 'SELECT stage, COUNT(*) as count FROM tasks GROUP BY stage');
  const stats = { pending: 0, in_progress: 0, completed: 0, failed: 0 };
  rows.forEach((row) => {
    stats[row.stage] = row.count;
  });
  return stats;
}
