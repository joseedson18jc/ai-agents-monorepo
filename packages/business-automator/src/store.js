import { resolve } from 'path';
import { openDb, createTable, insert, query, queryOne } from '@agents/shared/db';

const DB_PATH = resolve('data', 'business.sqlite');

export function initStore() {
  const db = openDb(DB_PATH);

  createTable(db, 'clients', {
    id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    name: 'TEXT NOT NULL',
    email: 'TEXT',
    phone: 'TEXT',
    notes: 'TEXT',
    last_contact: 'TEXT',
    created_at: "TEXT DEFAULT (datetime('now'))",
  });

  createTable(db, 'interactions', {
    id: 'INTEGER PRIMARY KEY AUTOINCREMENT',
    client_id: 'INTEGER REFERENCES clients(id)',
    type: 'TEXT NOT NULL',
    summary: 'TEXT',
    date: "TEXT DEFAULT (datetime('now'))",
  });

  return db;
}

export function addClient(db, { name, email, phone, notes }) {
  return insert(db, 'clients', { name, email, phone, notes });
}

export function listClients(db) {
  return query(db, 'SELECT * FROM clients ORDER BY name');
}

export function getClient(db, id) {
  return queryOne(db, 'SELECT * FROM clients WHERE id = ?', [id]);
}

export function addInteraction(db, clientId, type, summary) {
  insert(db, 'interactions', { client_id: clientId, type, summary });
  // Update last_contact
  db.prepare('UPDATE clients SET last_contact = datetime("now") WHERE id = ?').run(clientId);
}

export function getFollowUps(db) {
  return query(
    db,
    `SELECT c.*, MAX(i.date) as last_interaction
     FROM clients c
     LEFT JOIN interactions i ON c.id = i.client_id
     GROUP BY c.id
     HAVING last_interaction IS NULL OR last_interaction < datetime('now', '-14 days')
     ORDER BY last_interaction ASC`
  );
}
