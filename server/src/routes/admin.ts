import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db/database.js';
import { AuthRequest, adminAuth, signToken } from '../middleware/auth.js';
import { auditLog } from '../middleware/audit.js';
import { encrypt, maskApiKey } from '../utils/crypto.js';
import { restartCheckers } from '../services/checker.js';

const router = Router();

// ========== 认证 ==========

router.post('/api/admin/login', (req: AuthRequest, res: Response) => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: '用户名和密码不能为空' });
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: '用户名或密码错误' });
    return;
  }

  db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(user.id);
  const token = signToken(user.id, user.username);
  res.json({ token, expiresIn: 604800, user: { id: user.id, username: user.username } });
});

router.post('/api/admin/change-password', adminAuth, (req: AuthRequest, res: Response) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    res.status(400).json({ error: '旧密码和新密码不能为空' });
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.sub) as any;
  if (!bcrypt.compareSync(oldPassword, user.password_hash)) {
    res.status(401).json({ error: '旧密码错误' });
    return;
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
  res.json({ message: '密码已修改' });
});

// ========== LLM 服务商管理 ==========

router.get('/api/admin/llm/providers', adminAuth, (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const providers = db.prepare('SELECT * FROM llm_providers ORDER BY created_at DESC').all() as any[];
  const result = providers.map(p => ({
    ...p,
    api_key_masked: maskApiKey('***encrypted***'),
    api_key_encrypted: undefined,
  }));
  res.json(result);
});

router.post('/api/admin/llm/providers', adminAuth, auditLog('llm_provider'), (req: AuthRequest, res: Response) => {
  const { name, type, api_key, base_url, models, check_interval } = req.body;
  if (!name || !type || !api_key) {
    res.status(400).json({ error: 'name, type, api_key 不能为空' });
    return;
  }

  const defaultUrls: Record<string, string> = {
    openai: 'https://api.openai.com/v1',
    claude: 'https://api.anthropic.com/v1',
    gemini: 'https://generativelanguage.googleapis.com/v1beta',
  };

  const db = getDb();
  const encrypted = encrypt(api_key);
  const result = db.prepare(
    'INSERT INTO llm_providers (name, type, api_key_encrypted, base_url, check_interval) VALUES (?, ?, ?, ?, ?)'
  ).run(name, type, encrypted, base_url || defaultUrls[type] || '', check_interval || 60);

  const providerId = result.lastInsertRowid;

  // 批量添加模型
  if (models && Array.isArray(models)) {
    const insertModel = db.prepare(
      'INSERT INTO llm_models (provider_id, model_name, display_name) VALUES (?, ?, ?)'
    );
    for (const m of models) {
      insertModel.run(providerId, m.model_name, m.display_name || m.model_name);
    }
  }

  res.status(201).json({ id: providerId, message: '服务商已添加' });
  restartCheckers();
});

router.put('/api/admin/llm/providers/:id', adminAuth, auditLog('llm_provider'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { name, api_key, base_url, is_active, check_interval } = req.body;
  const db = getDb();

  const updates: string[] = [];
  const values: any[] = [];

  if (name !== undefined) { updates.push('name = ?'); values.push(name); }
  if (api_key !== undefined) { updates.push('api_key_encrypted = ?'); values.push(encrypt(api_key)); }
  if (base_url !== undefined) { updates.push('base_url = ?'); values.push(base_url); }
  if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }
  if (check_interval !== undefined) { updates.push('check_interval = ?'); values.push(check_interval); }

  if (updates.length === 0) {
    res.status(400).json({ error: '没有要更新的字段' });
    return;
  }

  updates.push('updated_at = datetime(\'now\')');
  values.push(id);

  db.prepare(`UPDATE llm_providers SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ message: '服务商已更新' });
  restartCheckers();
});

router.delete('/api/admin/llm/providers/:id', adminAuth, auditLog('llm_provider'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM llm_providers WHERE id = ?').run(req.params.id);
  res.json({ message: '服务商已删除' });
  restartCheckers();
});

// ========== LLM 模型管理 ==========

router.post('/api/admin/llm/models', adminAuth, auditLog('llm_model'), (req: AuthRequest, res: Response) => {
  const { provider_id, model_name, display_name } = req.body;
  if (!provider_id || !model_name) {
    res.status(400).json({ error: 'provider_id 和 model_name 不能为空' });
    return;
  }

  const db = getDb();
  const result = db.prepare(
    'INSERT INTO llm_models (provider_id, model_name, display_name) VALUES (?, ?, ?)'
  ).run(provider_id, model_name, display_name || model_name);

  res.status(201).json({ id: result.lastInsertRowid, message: '模型已添加' });
  restartCheckers();
});

router.delete('/api/admin/llm/models/:id', adminAuth, auditLog('llm_model'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM llm_models WHERE id = ?').run(req.params.id);
  res.json({ message: '模型已删除' });
  restartCheckers();
});

// ========== 公司信息管理 ==========

router.put('/api/admin/company', adminAuth, auditLog('company'), (req: AuthRequest, res: Response) => {
  const { name, tax_id, address, bank_name, bank_account, contact_phone, contact_email } = req.body;
  const db = getDb();

  db.prepare(`
    UPDATE companies SET name = ?, tax_id = ?, address = ?, bank_name = ?,
    bank_account = ?, contact_phone = ?, contact_email = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(name, tax_id, address, bank_name, bank_account, contact_phone, contact_email);

  res.json({ message: '公司信息已更新' });
});

// ========== 发票管理 ==========

router.post('/api/admin/invoices', adminAuth, auditLog('invoice'), (req: AuthRequest, res: Response) => {
  const { invoice_no, date, customer_name, customer_tax_id, description, items, tax_rate } = req.body;
  if (!invoice_no || !date) {
    res.status(400).json({ error: 'invoice_no 和 date 不能为空' });
    return;
  }

  const db = getDb();
  const rate = tax_rate || 0.06;

  let subtotal = 0;
  if (items && Array.isArray(items)) {
    subtotal = items.reduce((sum: number, item: any) => sum + (item.quantity || 1) * (item.unit_price || 0), 0);
  }
  const taxAmount = subtotal * rate;
  const total = subtotal + taxAmount;

  const result = db.prepare(`
    INSERT INTO invoices (invoice_no, date, customer_name, customer_tax_id, description,
      amount_subtotal, tax_rate, tax_amount, amount_total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(invoice_no, date, customer_name, customer_tax_id, description, subtotal, rate, taxAmount, total);

  const invoiceId = result.lastInsertRowid;

  if (items && Array.isArray(items)) {
    const insertItem = db.prepare(
      'INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, amount) VALUES (?, ?, ?, ?, ?)'
    );
    for (const item of items) {
      const amount = (item.quantity || 1) * (item.unit_price || 0);
      insertItem.run(invoiceId, item.description, item.quantity || 1, item.unit_price || 0, amount);
    }
  }

  res.status(201).json({ id: invoiceId, message: '发票已创建' });
});

router.put('/api/admin/invoices/:id', adminAuth, auditLog('invoice'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { status, customer_name, customer_tax_id, description } = req.body;
  const db = getDb();

  const updates: string[] = [];
  const values: any[] = [];

  if (status !== undefined) {
    updates.push('status = ?');
    values.push(status);
    if (status === 'paid') {
      updates.push('paid_at = datetime(\'now\')');
    }
  }
  if (customer_name !== undefined) { updates.push('customer_name = ?'); values.push(customer_name); }
  if (customer_tax_id !== undefined) { updates.push('customer_tax_id = ?'); values.push(customer_tax_id); }
  if (description !== undefined) { updates.push('description = ?'); values.push(description); }

  if (updates.length === 0) {
    res.status(400).json({ error: '没有要更新的字段' });
    return;
  }

  updates.push('updated_at = datetime(\'now\')');
  values.push(id);

  db.prepare(`UPDATE invoices SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ message: '发票已更新' });
});

router.delete('/api/admin/invoices/:id', adminAuth, auditLog('invoice'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM invoices WHERE id = ?').run(req.params.id);
  res.json({ message: '发票已删除' });
});

// 月度财务报表
router.get('/api/admin/invoices/report', adminAuth, (_req: AuthRequest, res: Response) => {
  const db = getDb();
  const report = db.prepare(`
    SELECT
      substr(date, 1, 7) as month,
      COUNT(*) as total,
      SUM(CASE WHEN status != 'void' THEN amount_total ELSE 0 END) as total_amount,
      SUM(CASE WHEN status = 'paid' THEN amount_total ELSE 0 END) as paid_amount,
      SUM(CASE WHEN status = 'issued' THEN amount_total ELSE 0 END) as issued_amount,
      SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_count,
      SUM(CASE WHEN status = 'issued' THEN 1 ELSE 0 END) as issued_count,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid_count,
      SUM(CASE WHEN status = 'void' THEN 1 ELSE 0 END) as void_count
    FROM invoices
    GROUP BY month
    ORDER BY month DESC
    LIMIT 24
  `).all();
  res.json(report);
});

// 导出发票信息 CSV
router.get('/api/admin/invoices/export-requests', adminAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const status = req.query.status as string;
  let sql = `SELECT invoice_no, date, customer_name, customer_tax_id, contact_email, contact_phone,
    description, amount_subtotal, tax_amount, amount_total, status, created_at FROM invoices`;
  const params: any[] = [];
  if (status) {
    sql += ' WHERE status = ?';
    params.push(status);
  }
  sql += ' ORDER BY created_at DESC';
  const invoices = db.prepare(sql).all(...params) as any[];
  const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['发票号', '日期', '客户名称', '纳税人识别号', '联系邮箱', '联系电话', '说明', '小计', '税额', '合计', '状态', '创建时间'];
  const csv = [
    headers.map(escape).join(','),
    ...invoices.map(inv => [
      inv.invoice_no, inv.date, inv.customer_name, inv.customer_tax_id,
      inv.contact_email, inv.contact_phone, inv.description,
      inv.amount_subtotal, inv.tax_amount, inv.amount_total, inv.status, inv.created_at,
    ].map(escape).join(',')),
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="invoices_${Date.now()}.csv"`);
  res.send('\uFEFF' + csv);
});

// ========== 文档管理 ==========

router.get('/api/admin/docs/categories', adminAuth, (_req: AuthRequest, res: Response) => {
  res.json(getDb().prepare('SELECT * FROM document_categories ORDER BY sort_order').all());
});

router.post('/api/admin/docs/categories/reorder', adminAuth, (req: AuthRequest, res: Response) => {
  const { orders } = req.body;
  if (!Array.isArray(orders)) { res.status(400).json({ error: '格式错误' }); return; }
  const db = getDb();
  const update = db.prepare('UPDATE document_categories SET sort_order = ? WHERE id = ?');
  for (const { id, sort_order } of orders) update.run(sort_order, id);
  res.json({ message: '排序已更新' });
});

router.post('/api/admin/docs/categories', adminAuth, auditLog('doc_category'), (req: AuthRequest, res: Response) => {
  const { name, slug, sort_order } = req.body;
  const db = getDb();
  const result = db.prepare(
    'INSERT INTO document_categories (name, slug, sort_order) VALUES (?, ?, ?)'
  ).run(name, slug, sort_order || 0);
  res.status(201).json({ id: result.lastInsertRowid });
});

router.put('/api/admin/docs/categories/:id', adminAuth, auditLog('doc_category'), (req: AuthRequest, res: Response) => {
  const { name, slug, sort_order } = req.body;
  const db = getDb();
  const updates: string[] = [], values: any[] = [];
  if (name !== undefined) { updates.push('name = ?'); values.push(name); }
  if (slug !== undefined) { updates.push('slug = ?'); values.push(slug); }
  if (sort_order !== undefined) { updates.push('sort_order = ?'); values.push(sort_order); }
  if (!updates.length) { res.status(400).json({ error: '无更新字段' }); return; }
  values.push(req.params.id);
  db.prepare(`UPDATE document_categories SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ message: '已更新' });
});

router.delete('/api/admin/docs/categories/:id', adminAuth, auditLog('doc_category'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('UPDATE documents SET category_id = NULL WHERE category_id = ?').run(req.params.id);
  db.prepare('DELETE FROM document_categories WHERE id = ?').run(req.params.id);
  res.json({ message: '已删除' });
});

router.post('/api/admin/docs', adminAuth, auditLog('document'), (req: AuthRequest, res: Response) => {
  const { title, slug, content_html, category_id, is_published } = req.body;
  if (!title || !slug) {
    res.status(400).json({ error: 'title 和 slug 不能为空' });
    return;
  }

  const db = getDb();
  const result = db.prepare(
    'INSERT INTO documents (title, slug, content_html, category_id, is_published) VALUES (?, ?, ?, ?, ?)'
  ).run(title, slug, content_html || '', category_id || null, is_published ? 1 : 0);

  res.status(201).json({ id: result.lastInsertRowid, message: '文档已创建' });
});

router.put('/api/admin/docs/:id', adminAuth, auditLog('document'), (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { title, content_html, category_id, is_published } = req.body;
  const db = getDb();

  const updates: string[] = [];
  const values: any[] = [];

  if (title !== undefined) { updates.push('title = ?'); values.push(title); }
  if (content_html !== undefined) {
    updates.push('content_html = ?');
    values.push(content_html);
    updates.push('version = version + 1');
  }
  if (category_id !== undefined) { updates.push('category_id = ?'); values.push(category_id); }
  if (is_published !== undefined) { updates.push('is_published = ?'); values.push(is_published ? 1 : 0); }

  updates.push('updated_at = datetime(\'now\')');
  values.push(id);

  db.prepare(`UPDATE documents SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ message: '文档已更新' });
});

router.delete('/api/admin/docs/:id', adminAuth, auditLog('document'), (req: AuthRequest, res: Response) => {
  const db = getDb();
  db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.id);
  res.json({ message: '文档已删除' });
});

// ========== 审计日志 ==========

router.get('/api/admin/audit-logs', adminAuth, (req: AuthRequest, res: Response) => {
  const db = getDb();
  const limit = parseInt(req.query.limit as string) || 100;
  const offset = parseInt(req.query.offset as string) || 0;
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT ? OFFSET ?').all(limit, offset);
  const total = (db.prepare('SELECT COUNT(*) as count FROM audit_logs').get() as any).count;
  res.json({ logs, total });
});

// ========== 告警配置 ==========

router.get('/api/admin/alerts', adminAuth, (_req: AuthRequest, res: Response) => {
  const db = getDb();
  res.json(db.prepare('SELECT * FROM alert_configs ORDER BY created_at DESC').all());
});

router.post('/api/admin/alerts', adminAuth, (req: AuthRequest, res: Response) => {
  const { name, type, url } = req.body;
  if (!name || !url) { res.status(400).json({ error: 'name 和 url 不能为空' }); return; }
  const db = getDb();
  const result = db.prepare('INSERT INTO alert_configs (name, type, url) VALUES (?, ?, ?)').run(name, type || 'webhook', url);
  res.status(201).json({ id: result.lastInsertRowid });
});

router.put('/api/admin/alerts/:id', adminAuth, (req: AuthRequest, res: Response) => {
  const { name, url, is_active } = req.body;
  const db = getDb();
  const updates: string[] = [], values: any[] = [];
  if (name !== undefined) { updates.push('name = ?'); values.push(name); }
  if (url !== undefined) { updates.push('url = ?'); values.push(url); }
  if (is_active !== undefined) { updates.push('is_active = ?'); values.push(is_active ? 1 : 0); }
  if (updates.length === 0) { res.status(400).json({ error: '无更新字段' }); return; }
  values.push(req.params.id);
  db.prepare(`UPDATE alert_configs SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  res.json({ message: '已更新' });
});

router.delete('/api/admin/alerts/:id', adminAuth, (req: AuthRequest, res: Response) => {
  getDb().prepare('DELETE FROM alert_configs WHERE id = ?').run(req.params.id);
  res.json({ message: '已删除' });
});

export default router;
