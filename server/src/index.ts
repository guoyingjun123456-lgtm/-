import express from 'express';
import cors from 'cors';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';

import { initializeDatabase } from './db/database.js';
import { adminAuth, AuthRequest } from './middleware/auth.js';
import { auditLog } from './middleware/audit.js';
import { startCheckers } from './services/checker.js';
import { startInvoiceCleanup, generateInvoicePDF, batchExportInvoices } from './services/invoice.js';
import { startDocSync } from './services/doc-sync.js';
import { getDb } from './db/database.js';

import adminRoutes from './routes/admin.js';
import llmRoutes from './routes/llm.js';
import invoiceRoutes from './routes/invoices.js';
import docRoutes from './routes/docs.js';
import streamRoutes from './routes/stream.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3000');

const app = express();

// 基础中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// 静态文件（上传的支付截图等）
app.use('/uploads', express.static(join(__dirname, '..', 'uploads')));

// 路由
app.use(adminRoutes);
app.use(llmRoutes);
app.use(invoiceRoutes);
app.use(docRoutes);
app.use(streamRoutes);

// ========== 文件上传 ==========

const upload = multer({
  storage: multer.diskStorage({
    destination: join(__dirname, '..', 'uploads'),
    filename: (_req, file, cb) => {
      const ext = file.originalname.split('.').pop();
      cb(null, `proof_${Date.now()}.${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const uploadInvoice = multer({
  storage: multer.diskStorage({
    destination: join(__dirname, '..', 'uploads'),
    filename: (_req, file, cb) => {
      const ext = file.originalname.split('.').pop();
      cb(null, `invoice_${Date.now()}.${ext}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
});

app.post(
  '/api/admin/invoices/:id/upload-proof',
  adminAuth,
  upload.single('file'),
  auditLog('invoice_proof'),
  (req: AuthRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: '没有上传文件' });
      return;
    }

    const db = getDb();
    const url = `/uploads/${req.file.filename}`;

    db.prepare("UPDATE invoices SET payment_proof_url = ?, updated_at = datetime('now') WHERE id = ?")
      .run(url, req.params.id);

    db.prepare(
      'INSERT INTO invoice_attachments (invoice_id, file_type, file_url, original_name) VALUES (?, ?, ?, ?)'
    ).run(req.params.id, req.file.mimetype, url, req.file.originalname);

    res.json({ url, message: '支付截图已上传' });
  }
);

// 用户申请发票时上传付款截图（公开）
app.post(
  '/api/invoices/request/:id/screenshot',
  upload.single('file'),
  (req, res) => {
    if (!req.file) { res.status(400).json({ error: '没有上传文件' }); return; }
    const db = getDb();
    const invoice = db.prepare('SELECT id FROM invoices WHERE id = ?').get(req.params.id) as any;
    if (!invoice) { res.status(404).json({ error: '发票不存在' }); return; }
    const url = `/uploads/${req.file.filename}`;
    db.prepare("UPDATE invoices SET payment_proof_url = ? WHERE id = ?").run(url, req.params.id);
    res.json({ url });
  }
);

// 管理员上传已开具的发票文件（支持 PDF、ZIP、图片等）
app.post(
  '/api/admin/invoices/:id/upload-invoice',
  adminAuth,
  uploadInvoice.single('file'),
  auditLog('invoice_file'),
  (req: AuthRequest, res) => {
    if (!req.file) { res.status(400).json({ error: '没有上传文件' }); return; }
    const db = getDb();
    const url = `/uploads/${req.file.filename}`;
    db.prepare("UPDATE invoices SET invoice_file_url = ?, updated_at = datetime('now') WHERE id = ?")
      .run(url, req.params.id);
    res.json({ url, message: '发票文件已上传' });
  }
);

// ========== 发票 PDF 下载 ==========

app.get('/api/invoices/:id/download', async (req, res) => {
  try {
    const pdf = await generateInvoicePDF(parseInt(req.params.id));
    const db = getDb();
    const invoice = db.prepare('SELECT invoice_no FROM invoices WHERE id = ?').get(req.params.id) as any;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice?.invoice_no || 'invoice'}.pdf"`);
    res.send(pdf);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 批量导出
app.post('/api/admin/invoices/batch/export', adminAuth, async (req: AuthRequest, res) => {
  const { invoice_ids } = req.body;
  if (!invoice_ids || !Array.isArray(invoice_ids) || invoice_ids.length === 0) {
    res.status(400).json({ error: '请提供 invoice_ids 数组' });
    return;
  }

  try {
    const zip = await batchExportInvoices(invoice_ids);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="invoices_${Date.now()}.zip"`);
    res.send(zip);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ========== 启动 ==========

initializeDatabase();

app.listen(PORT, () => {
  console.log(`\n🚀 API 监控系统后端已启动: http://localhost:${PORT}`);
  console.log(`   SSE 地址: http://localhost:${PORT}/api/stream`);
  console.log('');

  startCheckers();
  startInvoiceCleanup();
  startDocSync();
});
