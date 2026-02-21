import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

export function openDb(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function createTable(db, name, columns) {
  const cols = Object.entries(columns)
    .map(([col, type]) => `${col} ${type}`)
    .join(', ');
  db.exec(`CREATE TABLE IF NOT EXISTS ${name} (${cols})`);
}

export function insert(db, table, row) {
  const keys = Object.keys(row);
  const placeholders = keys.map(() => '?').join(', ');
  const stmt = db.prepare(
    `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`
  );
  return stmt.run(...keys.map((k) => row[k]));
}

export function query(db, sql, params = []) {
  return db.prepare(sql).all(...params);
}

export function queryOne(db, sql, params = []) {
  return db.prepare(sql).get(...params);
}

export function run(db, sql, params = []) {
  return db.prepare(sql).run(...params);
}
