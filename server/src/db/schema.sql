-- 超管用户表
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  last_login TEXT
);

-- LLM 服务商
CREATE TABLE IF NOT EXISTS llm_providers (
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

-- LLM 模型
CREATE TABLE IF NOT EXISTS llm_models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  model_name TEXT NOT NULL,
  display_name TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES llm_providers(id) ON DELETE CASCADE
);

-- LLM 检测结果
CREATE TABLE IF NOT EXISTS llm_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id INTEGER NOT NULL,
  timestamp TEXT DEFAULT (datetime('now')),
  is_available INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER,
  status_code INTEGER,
  input_tokens INTEGER,
  output_tokens INTEGER,
  error_msg TEXT,
  FOREIGN KEY (model_id) REFERENCES llm_models(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_llm_checks_model_time ON llm_checks(model_id, timestamp DESC);

-- 公司信息
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  tax_id TEXT,
  address TEXT,
  bank_name TEXT,
  bank_account TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  logo_url TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

-- 发票
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL DEFAULT 1,
  invoice_no TEXT UNIQUE NOT NULL,
  date TEXT NOT NULL,
  customer_name TEXT,
  customer_tax_id TEXT,
  description TEXT,
  amount_subtotal REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0.06,
  tax_amount REAL NOT NULL DEFAULT 0,
  amount_total REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'issued', 'paid', 'void')),
  contact_email TEXT,
  contact_phone TEXT,
  invoice_file_url TEXT,
  payment_proof_url TEXT,
  paid_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  expires_at TEXT,
  FOREIGN KEY (company_id) REFERENCES companies(id)
);

-- 发票明细
CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

-- 发票附件
CREATE TABLE IF NOT EXISTS invoice_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'image',
  file_url TEXT NOT NULL,
  original_name TEXT,
  uploaded_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

-- 文档分类
CREATE TABLE IF NOT EXISTS document_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  sort_order INTEGER DEFAULT 0
);

-- 文档
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  version INTEGER DEFAULT 1,
  is_published INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES document_categories(id)
);

-- 审计日志
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id INTEGER,
  old_value TEXT,
  new_value TEXT,
  changed_by TEXT DEFAULT 'admin',
  timestamp TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON audit_logs(timestamp DESC);

-- 故障事件记录
CREATE TABLE IF NOT EXISTS outage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  model_id INTEGER NOT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  recovered_at TEXT,
  duration_seconds INTEGER,
  FOREIGN KEY (provider_id) REFERENCES llm_providers(id) ON DELETE CASCADE,
  FOREIGN KEY (model_id) REFERENCES llm_models(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_outage_events_provider ON outage_events(provider_id, started_at DESC);

-- 告警配置
CREATE TABLE IF NOT EXISTS alert_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'webhook',
  url TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
