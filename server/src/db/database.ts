import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DB_PATH = join(__dirname, '..', '..', 'data.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

export function initializeDatabase(): void {
  const database = getDb();
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  database.exec(schema);

  // 迁移：invoices 表新增字段（兼容旧数据库）
  for (const sql of [
    'ALTER TABLE invoices ADD COLUMN contact_email TEXT',
    'ALTER TABLE invoices ADD COLUMN contact_phone TEXT',
    'ALTER TABLE invoices ADD COLUMN invoice_file_url TEXT',
  ]) {
    try { database.exec(sql); } catch { /* column already exists */ }
  }

  // 迁移：去掉 llm_providers.type 的 CHECK 约束（如果存在旧约束）
  try {
    const tableInfo = database.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='llm_providers'").get() as any;
    if (tableInfo?.sql?.includes("CHECK(type IN")) {
      database.exec(`
        PRAGMA foreign_keys = OFF;
        BEGIN;
        ALTER TABLE llm_providers RENAME TO _llm_providers_old;
        CREATE TABLE llm_providers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          api_key_encrypted TEXT NOT NULL,
          base_url TEXT NOT NULL,
          is_active INTEGER DEFAULT 1,
          check_interval INTEGER DEFAULT 60,
          created_at TEXT DEFAULT (datetime('now')),
          updated_at TEXT DEFAULT (datetime('now'))
        );
        INSERT INTO llm_providers SELECT * FROM _llm_providers_old;
        DROP TABLE _llm_providers_old;
        COMMIT;
        PRAGMA foreign_keys = ON;
      `);
      console.log('✅ 已迁移 llm_providers 表（移除类型限制）');
    }
  } catch (e) {
    // 迁移失败不影响启动
  }

  // 初始化超管（如果不存在）
  const admin = database.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!admin) {
    const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const hash = bcrypt.hashSync(defaultPassword, 10);
    database.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
    console.log('✅ 超管账户已创建');
    console.log(`   用户名: admin`);
    console.log(`   密码: ${defaultPassword}`);
    console.log('   ⚠️  请尽快修改密码！');
  }

  // 初始化默认公司（如果不存在）
  const company = database.prepare('SELECT id FROM companies LIMIT 1').get();
  if (!company) {
    database.prepare(
      'INSERT INTO companies (name, tax_id, address) VALUES (?, ?, ?)'
    ).run('我的公司', '', '');
    console.log('✅ 默认公司信息已创建（请通过后台修改）');
  }
}

export function closeDatabase(): void {
  if (db) {
    db.close();
  }
}
