import * as SQLite from 'expo-sqlite';

const DB_NAME = 'zypp_pay.db';

let _db: SQLite.SQLiteDatabase | null = null;

export const initDB = async () => {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  _db = db;

  // Migration: Add USDC columns if they don't exist
  // We use individual try-catch or PRAGMA checks because SQLite doesn't support "ADD COLUMN IF NOT EXISTS"
  try {
    await db.execAsync(`ALTER TABLE users ADD COLUMN usdc_balance REAL DEFAULT 0;`);
    console.log('[DB] Added usdc_balance column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE users ADD COLUMN locked_usdc REAL DEFAULT 0;`);
    console.log('[DB] Added locked_usdc column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE users ADD COLUMN pending_usdc REAL DEFAULT 0;`);
    console.log('[DB] Added pending_usdc column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE users ADD COLUMN usdc_initialized INTEGER DEFAULT 0;`);
    console.log('[DB] Added usdc_initialized column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE users ADD COLUMN usdc_delegated_amount REAL DEFAULT 0;`);
    console.log('[DB] Added usdc_delegated_amount column');
  } catch (e) { }

  // Migration: Add new transaction columns if they don't exist
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN fee REAL DEFAULT 0;`);
    console.log('[DB] Added fee column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN total REAL DEFAULT 0;`);
    console.log('[DB] Added total column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN direction TEXT;`);
    console.log('[DB] Added direction column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN tx_hash TEXT;`);
    console.log('[DB] Added tx_hash column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN relayer_job_id TEXT;`);
    console.log('[DB] Added relayer_job_id column');
  } catch (e) { }
  try {
    await db.execAsync(`ALTER TABLE sync_queue ADD COLUMN priority INTEGER DEFAULT 0;`);
    console.log('[DB] Added priority column');
  } catch (e) { }

  // 1. Users Table (Local)
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      zypp_id TEXT UNIQUE NOT NULL,
      profile_picture TEXT,
      last_nonce INTEGER DEFAULT 0,
      confirmed_balance REAL DEFAULT 0,
      usdc_balance REAL DEFAULT 0,
      usdc_initialized INTEGER DEFAULT 0,
      usdc_delegated_amount REAL DEFAULT 0,
      locked_funds REAL DEFAULT 0,
      locked_usdc REAL DEFAULT 0,
      pending_incoming REAL DEFAULT 0,
      pending_usdc REAL DEFAULT 0,
      sync_status TEXT NOT NULL,
      last_updated INTEGER
    );
  `);

  // 2. Transactions Table (Local)
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      sender TEXT,
      receiver TEXT,
      amount REAL NOT NULL,
      fee REAL DEFAULT 0,
      total REAL DEFAULT 0,
      nonce TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      signature TEXT,
      status TEXT NOT NULL,
      direction TEXT,
      tx_hash TEXT,
      relayer_job_id TEXT,
      metadata TEXT,
      FOREIGN KEY(sender) REFERENCES users(id),
      FOREIGN KEY(receiver) REFERENCES users(id)
    );
  `);

  // 3. Sync Queue Table (Local)
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      retry_count INTEGER DEFAULT 0,
      priority INTEGER DEFAULT 0,
      last_attempt INTEGER,
      status TEXT NOT NULL,
      error TEXT,
      relayer_job_id TEXT,
      data TEXT
    );
  `);

  return db;
};

export const getDB = async () => {
  if (!_db) throw new Error('[DB] Database not initialized. Call initDB() first.');
  return _db;
};
