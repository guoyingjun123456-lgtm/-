import { Router, Request, Response } from 'express';
import { getDb } from '../db/database.js';

const router = Router();

// 文档列表 + 分类
router.get('/api/docs', (_req: Request, res: Response) => {
  const db = getDb();

  const categories = db.prepare('SELECT * FROM document_categories ORDER BY sort_order').all();
  const documents = db.prepare(`
    SELECT d.id, d.title, d.slug, d.category_id, d.version, d.is_published, d.created_at, d.updated_at,
      c.name as category_name
    FROM documents d
    LEFT JOIN document_categories c ON d.category_id = c.id
    WHERE d.is_published = 1
    ORDER BY c.sort_order, d.title
  `).all();

  res.json({ categories, documents });
});

// 单个文档
router.get('/api/docs/:slug', (req: Request, res: Response) => {
  const db = getDb();
  const doc = db.prepare(`
    SELECT d.*, c.name as category_name
    FROM documents d
    LEFT JOIN document_categories c ON d.category_id = c.id
    WHERE d.slug = ? AND d.is_published = 1
  `).get(req.params.slug);

  if (!doc) {
    res.status(404).json({ error: '文档不存在' });
    return;
  }

  res.json(doc);
});

export default router;
