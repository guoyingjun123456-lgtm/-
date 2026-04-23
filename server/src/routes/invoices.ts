import { Router, Request, Response } from 'express';
import { getDb } from '../db/database.js';

const router = Router();

// 公司信息
router.get('/api/invoices/company', (_req: Request, res: Response) => {
  const db = getDb();
  const company = db.prepare('SELECT * FROM companies WHERE id = 1').get();
  res.json(company || {});
});

// 公开申请发票（无需登录）
router.post('/api/invoices/request', (req: Request, res: Response) => {
  const { customer_name, customer_tax_id, contact_email, contact_phone, description, amount } = req.body;

  if (!customer_name || !customer_name.trim()) {
    res.status(400).json({ error: '发票抬头不能为空' });
    return;
  }

  const db = getDb();
  const date = new Date().toISOString().slice(0, 10);
  const ts = Date.now().toString(36).toUpperCase();
  const invoice_no = `REQ-${date.replace(/-/g, '')}-${ts}`;
  const subtotal = parseFloat(amount) || 0;
  const tax = parseFloat((subtotal * 0.06).toFixed(2));
  const total = parseFloat((subtotal + tax).toFixed(2));

  const result = db.prepare(`
    INSERT INTO invoices
      (invoice_no, date, customer_name, customer_tax_id, contact_email, contact_phone, description, amount_subtotal, tax_rate, tax_amount, amount_total, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.06, ?, ?, 'draft')
  `).run(invoice_no, date, customer_name.trim(), customer_tax_id || '', contact_email || '', contact_phone || '', description || '', subtotal, tax, total);

  res.status(201).json({ id: result.lastInsertRowid, invoice_no, message: '申请已提交，我们将尽快处理' });
});

// 发票列表
router.get('/api/invoices', (req: Request, res: Response) => {
  const db = getDb();
  const status = req.query.status as string;
  const limit = parseInt(req.query.limit as string) || 50;
  const offset = parseInt(req.query.offset as string) || 0;

  let sql = 'SELECT * FROM invoices';
  const params: any[] = [];

  if (status) {
    sql += ' WHERE status = ?';
    params.push(status);
  }

  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const invoices = db.prepare(sql).all(...params);

  let countSql = 'SELECT COUNT(*) as count FROM invoices';
  const countParams: any[] = [];
  if (status) {
    countSql += ' WHERE status = ?';
    countParams.push(status);
  }
  const total = (db.prepare(countSql).get(...countParams) as any).count;

  // 统计
  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_count,
      SUM(CASE WHEN status = 'issued' THEN 1 ELSE 0 END) as issued_count,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid_count,
      SUM(CASE WHEN status = 'void' THEN 1 ELSE 0 END) as void_count,
      SUM(CASE WHEN status = 'paid' THEN amount_total ELSE 0 END) as paid_total,
      SUM(CASE WHEN status = 'issued' THEN amount_total ELSE 0 END) as issued_total
    FROM invoices
  `).get();

  res.json({ invoices, total, stats });
});

// 发票详情
router.get('/api/invoices/:id', (req: Request, res: Response) => {
  const db = getDb();
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id) as any;

  if (!invoice) {
    res.status(404).json({ error: '发票不存在' });
    return;
  }

  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(req.params.id);
  const attachments = db.prepare('SELECT * FROM invoice_attachments WHERE invoice_id = ?').all(req.params.id);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(invoice.company_id);

  res.json({ ...invoice, items, attachments, company });
});

export default router;
