import { readdirSync, readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { marked } from 'marked';
import { getDb } from '../db/database.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = join(__dirname, '..', '..', 'docs');

function extractTitle(markdown: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : 'Untitled';
}

function slugify(filename: string): string {
  return filename.replace(/\.md$/, '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5-]/g, '-');
}

export async function syncMarkdownDocs(): Promise<void> {
  if (!existsSync(DOCS_DIR)) {
    console.log('📄 文档目录不存在，跳过同步');
    return;
  }

  const files = readdirSync(DOCS_DIR).filter(f => f.endsWith('.md'));
  if (files.length === 0) return;

  const db = getDb();

  // 确保有默认分类
  const defaultCat = db.prepare('SELECT id FROM document_categories WHERE slug = ?').get('default') as any;
  let categoryId: number;
  if (!defaultCat) {
    const result = db.prepare(
      'INSERT INTO document_categories (name, slug, sort_order) VALUES (?, ?, ?)'
    ).run('默认分类', 'default', 0);
    categoryId = Number(result.lastInsertRowid);
  } else {
    categoryId = defaultCat.id;
  }

  for (const file of files) {
    const content = readFileSync(join(DOCS_DIR, file), 'utf-8');
    const html = await marked.parse(content);
    const title = extractTitle(content);
    const slug = slugify(file);

    const existing = db.prepare('SELECT id, content_html FROM documents WHERE slug = ?').get(slug) as any;

    if (existing) {
      if (existing.content_html !== html) {
        db.prepare(`
          UPDATE documents SET content_html = ?, title = ?, version = version + 1,
          updated_at = datetime('now') WHERE id = ?
        `).run(html, title, existing.id);
        console.log(`📄 文档已更新: ${file}`);
      }
    } else {
      db.prepare(`
        INSERT INTO documents (title, slug, content_html, category_id, is_published)
        VALUES (?, ?, ?, ?, 1)
      `).run(title, slug, html, categoryId);
      console.log(`📄 文档已导入: ${file}`);
    }
  }
}

export function startDocSync(): void {
  // 启动时同步
  syncMarkdownDocs().catch(err => console.error('文档同步失败:', err));

  // 每小时同步
  setInterval(() => {
    syncMarkdownDocs().catch(err => console.error('文档同步失败:', err));
  }, 3600000);

  console.log('📄 文档同步已启动（每小时）');
}
