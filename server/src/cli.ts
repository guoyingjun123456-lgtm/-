import { initializeDatabase, getDb } from './db/database.js';
import { encrypt, maskApiKey, decrypt } from './utils/crypto.js';
import { signToken } from './middleware/auth.js';
import bcrypt from 'bcryptjs';
import { createInterface } from 'readline';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = (q: string): Promise<string> => new Promise(r => rl.question(q, r));

async function main() {
  initializeDatabase();
  const command = process.argv[2];

  switch (command) {
    case 'admin:init': {
      const db = getDb();
      const password = await ask('设置超管密码: ');
      if (!password) { console.log('密码不能为空'); break; }
      const hash = bcrypt.hashSync(password, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hash, 'admin');
      console.log('✅ 超管密码已更新');
      break;
    }

    case 'admin:token': {
      const db = getDb();
      const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin') as any;
      if (!admin) { console.log('超管不存在，请先启动服务器'); break; }
      const token = signToken(admin.id, admin.username);
      console.log('\n超管 Token (7天有效):');
      console.log(token);
      break;
    }

    case 'llm:add': {
      const db = getDb();
      const name = await ask('服务商名称 (如 OpenAI): ');
      const type = await ask('类型 (openai/claude/gemini): ');
      if (!['openai', 'claude', 'gemini'].includes(type)) {
        console.log('无效类型'); break;
      }
      const apiKey = await ask('API Key: ');
      const baseUrl = await ask('Base URL (回车使用默认): ');

      const defaultUrls: Record<string, string> = {
        openai: 'https://api.openai.com/v1',
        claude: 'https://api.anthropic.com/v1',
        gemini: 'https://generativelanguage.googleapis.com/v1beta',
      };

      const encrypted = encrypt(apiKey);
      const result = db.prepare(
        'INSERT INTO llm_providers (name, type, api_key_encrypted, base_url) VALUES (?, ?, ?, ?)'
      ).run(name, type, encrypted, baseUrl || defaultUrls[type]);

      console.log(`✅ 服务商已添加 (ID: ${result.lastInsertRowid})`);

      // 添加模型
      let addMore = true;
      while (addMore) {
        const modelName = await ask('添加模型名称 (回车结束): ');
        if (!modelName) { addMore = false; break; }
        db.prepare(
          'INSERT INTO llm_models (provider_id, model_name, display_name) VALUES (?, ?, ?)'
        ).run(result.lastInsertRowid, modelName, modelName);
        console.log(`  ✅ 模型已添加: ${modelName}`);
      }
      break;
    }

    case 'llm:list': {
      const db = getDb();
      const providers = db.prepare(`
        SELECT p.*, GROUP_CONCAT(m.model_name) as models
        FROM llm_providers p
        LEFT JOIN llm_models m ON m.provider_id = p.id
        GROUP BY p.id
      `).all() as any[];

      if (providers.length === 0) {
        console.log('暂无服务商');
        break;
      }

      console.log('\n服务商列表:');
      console.log('─'.repeat(60));
      for (const p of providers) {
        const key = maskApiKey(decrypt(p.api_key_encrypted));
        console.log(`[${p.id}] ${p.name} (${p.type})`);
        console.log(`    API Key: ${key}`);
        console.log(`    Base URL: ${p.base_url}`);
        console.log(`    状态: ${p.is_active ? '✅ 启用' : '❌ 禁用'}`);
        console.log(`    模型: ${p.models || '无'}`);
        console.log('');
      }
      break;
    }

    case 'company:set': {
      const db = getDb();
      const name = await ask('公司名称: ');
      const taxId = await ask('税号: ');
      const address = await ask('地址: ');
      const bankName = await ask('开户银行: ');
      const bankAccount = await ask('银行账号: ');
      const phone = await ask('联系电话: ');
      const email = await ask('联系邮箱: ');

      db.prepare(`
        UPDATE companies SET name = ?, tax_id = ?, address = ?, bank_name = ?,
        bank_account = ?, contact_phone = ?, contact_email = ?, updated_at = datetime('now')
        WHERE id = 1
      `).run(name, taxId, address, bankName, bankAccount, phone, email);

      console.log('✅ 公司信息已更新');
      break;
    }

    case 'cleanup:run': {
      const db = getDb();
      const drafts = db.prepare(`
        DELETE FROM invoices WHERE status = 'draft'
        AND created_at < datetime('now', '-30 days')
      `).run();
      console.log(`删除了 ${drafts.changes} 张过期草稿`);

      const proofs = db.prepare(`
        UPDATE invoices SET payment_proof_url = NULL
        WHERE status = 'paid' AND paid_at < datetime('now', '-90 days')
        AND payment_proof_url IS NOT NULL
      `).run();
      console.log(`清理了 ${proofs.changes} 张发票的支付截图`);
      break;
    }

    default:
      console.log(`
API 监控系统 CLI

用法: npm run cli <命令>

命令:
  admin:init     设置超管密码
  admin:token    生成超管 Token
  llm:add        添加 LLM 服务商
  llm:list       查看所有服务商
  company:set    设置公司信息
  cleanup:run    手动执行清理
      `);
  }

  rl.close();
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
