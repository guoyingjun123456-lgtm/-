import { getDb } from '../db/database.js';
import cron from 'node-cron';
import PDFDocument from 'pdfkit';
import archiver from 'archiver';
import { Writable } from 'stream';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, unlinkSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface InvoiceRow {
  id: number;
  invoice_no: string;
  date: string;
  customer_name: string;
  customer_tax_id: string;
  description: string;
  amount_subtotal: number;
  tax_rate: number;
  tax_amount: number;
  amount_total: number;
  status: string;
  payment_proof_url: string | null;
}

interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

interface Company {
  name: string;
  tax_id: string;
  address: string;
  bank_name: string;
  bank_account: string;
  contact_phone: string;
  contact_email: string;
}

export function generateInvoicePDF(invoiceId: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const db = getDb();
    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId) as InvoiceRow;
    if (!invoice) return reject(new Error('发票不存在'));

    const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId) as InvoiceItem[];
    const company = db.prepare('SELECT * FROM companies WHERE id = 1').get() as Company;

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // 标题
    doc.fontSize(20).text(company?.name || '公司名称', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(16).text('发票', { align: 'center' });
    doc.moveDown();

    // 公司信息
    doc.fontSize(10);
    if (company?.tax_id) doc.text(`税号: ${company.tax_id}`);
    if (company?.address) doc.text(`地址: ${company.address}`);
    if (company?.contact_phone) doc.text(`电话: ${company.contact_phone}`);
    doc.moveDown();

    // 发票信息
    doc.fontSize(11);
    doc.text(`发票编号: ${invoice.invoice_no}`);
    doc.text(`日期: ${invoice.date}`);
    doc.text(`状态: ${invoice.status}`);
    if (invoice.customer_name) doc.text(`客户: ${invoice.customer_name}`);
    if (invoice.customer_tax_id) doc.text(`客户税号: ${invoice.customer_tax_id}`);
    if (invoice.description) doc.text(`描述: ${invoice.description}`);
    doc.moveDown();

    // 明细表头
    const tableTop = doc.y;
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('描述', 50, tableTop, { width: 200 });
    doc.text('数量', 260, tableTop, { width: 60, align: 'right' });
    doc.text('单价', 330, tableTop, { width: 80, align: 'right' });
    doc.text('金额', 420, tableTop, { width: 80, align: 'right' });
    doc.moveTo(50, tableTop + 15).lineTo(545, tableTop + 15).stroke();

    // 明细行
    doc.font('Helvetica');
    let y = tableTop + 25;
    for (const item of items) {
      doc.text(item.description, 50, y, { width: 200 });
      doc.text(String(item.quantity), 260, y, { width: 60, align: 'right' });
      doc.text(item.unit_price.toFixed(2), 330, y, { width: 80, align: 'right' });
      doc.text(item.amount.toFixed(2), 420, y, { width: 80, align: 'right' });
      y += 20;
    }

    // 合计
    doc.moveTo(50, y + 5).lineTo(545, y + 5).stroke();
    y += 15;
    doc.font('Helvetica-Bold');
    doc.text('小计:', 330, y, { width: 80, align: 'right' });
    doc.text(invoice.amount_subtotal.toFixed(2), 420, y, { width: 80, align: 'right' });
    y += 18;
    doc.text(`税额 (${(invoice.tax_rate * 100).toFixed(0)}%):`, 330, y, { width: 80, align: 'right' });
    doc.text(invoice.tax_amount.toFixed(2), 420, y, { width: 80, align: 'right' });
    y += 18;
    doc.fontSize(12);
    doc.text('总计:', 330, y, { width: 80, align: 'right' });
    doc.text(invoice.amount_total.toFixed(2), 420, y, { width: 80, align: 'right' });

    // 支付信息
    if (company?.bank_name) {
      y += 40;
      doc.fontSize(10).font('Helvetica');
      doc.text('银行付款信息:', 50, y);
      y += 15;
      doc.text(`开户银行: ${company.bank_name}`, 50, y);
      y += 15;
      if (company.bank_account) doc.text(`账号: ${company.bank_account}`, 50, y);
    }

    doc.end();
  });
}

export async function batchExportInvoices(invoiceIds: number[]): Promise<Buffer> {
  return new Promise(async (resolve, reject) => {
    const chunks: Buffer[] = [];
    const archive = archiver('zip', { zlib: { level: 9 } });

    const writable = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    });

    writable.on('finish', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);
    archive.pipe(writable);

    for (const id of invoiceIds) {
      try {
        const pdf = await generateInvoicePDF(id);
        const db = getDb();
        const invoice = db.prepare('SELECT invoice_no FROM invoices WHERE id = ?').get(id) as any;
        archive.append(pdf, { name: `${invoice?.invoice_no || id}.pdf` });
      } catch (err) {
        console.error(`生成发票 PDF 失败 [${id}]:`, err);
      }
    }

    await archive.finalize();
  });
}

export function startInvoiceCleanup(): void {
  // 每天 02:00 删除 30 天前的 draft，同时清理磁盘文件
  cron.schedule('0 2 * * *', () => {
    const db = getDb();
    const uploadsDir = join(__dirname, '..', '..', 'uploads');
    const old = db.prepare(`
      SELECT id, payment_proof_url FROM invoices
      WHERE status = 'draft' AND created_at < datetime('now', '-30 days')
    `).all() as any[];
    for (const inv of old) {
      if (inv.payment_proof_url) {
        const file = join(uploadsDir, inv.payment_proof_url.replace('/uploads/', ''));
        if (existsSync(file)) { try { unlinkSync(file); } catch {} }
      }
    }
    const result = db.prepare(`
      DELETE FROM invoices WHERE status = 'draft'
      AND created_at < datetime('now', '-30 days')
    `).run();
    if (result.changes > 0) {
      console.log(`[发票清理] 删除了 ${result.changes} 张过期草稿`);
    }
  });

  // 每天 03:00 清理 90 天前已支付发票的支付截图
  cron.schedule('0 3 * * *', () => {
    const db = getDb();
    const result = db.prepare(`
      UPDATE invoices SET payment_proof_url = NULL
      WHERE status = 'paid' AND paid_at < datetime('now', '-90 days')
      AND payment_proof_url IS NOT NULL
    `).run();
    if (result.changes > 0) {
      console.log(`[发票清理] 清理了 ${result.changes} 张发票的支付截图`);
    }
  });

  // 每天 04:00 清理 180 天前已处理发票的发票文件
  cron.schedule('0 4 * * *', () => {
    const db = getDb();
    const uploadsDir = join(__dirname, '..', '..', 'uploads');
    const old = db.prepare(`
      SELECT id, invoice_file_url FROM invoices
      WHERE invoice_file_url IS NOT NULL AND updated_at < datetime('now', '-180 days')
      AND status IN ('paid', 'void')
    `).all() as any[];
    let count = 0;
    for (const inv of old) {
      const file = join(uploadsDir, inv.invoice_file_url.replace('/uploads/', ''));
      if (existsSync(file)) { try { unlinkSync(file); count++; } catch {} }
      db.prepare("UPDATE invoices SET invoice_file_url = NULL WHERE id = ?").run(inv.id);
    }
    if (count > 0) console.log(`[发票清理] 清理了 ${count} 个过期发票文件`);
  });

  console.log('🗑️  发票定时清理任务已启动');
}
