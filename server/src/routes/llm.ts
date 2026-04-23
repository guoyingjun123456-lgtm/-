import { Router, Request, Response } from 'express';
import { getDb } from '../db/database.js';
import { checkProviderNow } from '../services/checker.js';

const router = Router();

function calcP95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil(0.95 * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

// 汇总统计
router.get('/api/llm/overview', (_req: Request, res: Response) => {
  const db = getDb();
  const totalModels = (db.prepare('SELECT COUNT(*) as count FROM llm_providers WHERE is_active = 1').get() as any).count;
  const recentChecks = db.prepare(`
    SELECT p.id,
      (SELECT is_available FROM llm_checks c JOIN llm_models m ON c.model_id = m.id WHERE m.provider_id = p.id ORDER BY c.timestamp DESC LIMIT 1) as last_available,
      (SELECT latency_ms FROM llm_checks c JOIN llm_models m ON c.model_id = m.id WHERE m.provider_id = p.id ORDER BY c.timestamp DESC LIMIT 1) as last_latency
    FROM llm_providers p WHERE p.is_active = 1
  `).all() as any[];

  const available = recentChecks.filter(c => c.last_available === 1).length;
  const unavailable = recentChecks.filter(c => c.last_available === 0).length;
  const latencies = recentChecks.filter(c => c.last_latency != null).map(c => c.last_latency);
  const avgLatency = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
  const totalChecks = (db.prepare('SELECT COUNT(*) as count FROM llm_checks').get() as any).count;
  const successChecks = (db.prepare('SELECT COUNT(*) as count FROM llm_checks WHERE is_available = 1').get() as any).count;
  const successRate = totalChecks > 0 ? ((successChecks / totalChecks) * 100).toFixed(2) : '0.00';

  res.json({ total_models: totalModels, available, unavailable, unchecked: totalModels - available - unavailable, avg_latency_ms: avgLatency, success_rate: parseFloat(successRate), check_interval: 60 });
});

// 按服务商聚合（含 P95 + 最近故障）
router.get('/api/llm/providers', (req: Request, res: Response) => {
  const db = getDb();
  const hours = parseFloat(req.query.hours as string) || 1.5;
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);

  const providers = db.prepare(`
    SELECT p.id, p.name, p.type, p.check_interval
    FROM llm_providers p WHERE p.is_active = 1 ORDER BY p.name
  `).all() as any[];

  const result = providers.map(p => {
    const models = db.prepare('SELECT id FROM llm_models WHERE provider_id = ? AND is_active = 1').all(p.id) as any[];
    const modelIds = models.map((m: any) => m.id);

    if (modelIds.length === 0) {
      return { id: p.id, provider_name: p.name, provider_type: p.type, check_interval: p.check_interval, latest_check: null, availability: 0, total_checks: 0, error_checks: 0, p95_latency: 0, recent_history: [], last_outage: null };
    }

    const ph = modelIds.map(() => '?').join(',');
    const latest = db.prepare(`SELECT is_available, latency_ms, error_msg, timestamp FROM llm_checks WHERE model_id IN (${ph}) ORDER BY timestamp DESC LIMIT 1`).get(...modelIds) as any;
    const recentChecks = db.prepare(`SELECT is_available, latency_ms, timestamp FROM llm_checks WHERE model_id IN (${ph}) AND timestamp >= ? ORDER BY timestamp ASC`).all(...modelIds, since) as any[];

    const totalChecks = recentChecks.length;
    const successChecks = recentChecks.filter((c: any) => c.is_available === 1).length;
    const availability = totalChecks > 0 ? parseFloat(((successChecks / totalChecks) * 100).toFixed(2)) : 0;
    const successLatencies = recentChecks.filter((c: any) => c.is_available === 1).map((c: any) => c.latency_ms);
    const p95Latency = calcP95(successLatencies);

    // 最近一次故障事件
    const lastOutage = db.prepare(`
      SELECT started_at, recovered_at, duration_seconds FROM outage_events
      WHERE provider_id = ? ORDER BY started_at DESC LIMIT 1
    `).get(p.id) as any;

    return {
      id: p.id,
      provider_name: p.name,
      provider_type: p.type,
      check_interval: p.check_interval,
      latest_check: latest || null,
      availability,
      total_checks: totalChecks,
      error_checks: totalChecks - successChecks,
      p95_latency: p95Latency,
      recent_history: recentChecks,
      last_outage: lastOutage || null,
    };
  });

  res.json(result);
});

// 手动立即检测
const checkCooldowns = new Map<number, number>();
router.post('/api/llm/providers/:id/check', async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  const now = Date.now();
  const last = checkCooldowns.get(id) || 0;
  if (now - last < 15000) {
    res.status(429).json({ error: '请稍候再试（15s 冷却）' });
    return;
  }
  checkCooldowns.set(id, now);
  checkProviderNow(id).catch(() => {});
  res.json({ message: '检测已触发' });
});

// 故障事件列表
router.get('/api/llm/providers/:id/outages', (req: Request, res: Response) => {
  const db = getDb();
  const limit = parseInt(req.query.limit as string) || 20;
  const outages = db.prepare(`
    SELECT o.*, m.model_name FROM outage_events o
    JOIN llm_models m ON o.model_id = m.id
    WHERE o.provider_id = ? ORDER BY o.started_at DESC LIMIT ?
  `).all(req.params.id, limit);
  res.json(outages);
});

// 所有模型列表（兼容旧接口）
router.get('/api/llm/models', (req: Request, res: Response) => {
  const db = getDb();
  const hours = parseFloat(req.query.hours as string) || 1.5;
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  const models = db.prepare(`SELECT m.*, p.name as provider_name, p.type as provider_type, p.check_interval FROM llm_models m JOIN llm_providers p ON m.provider_id = p.id WHERE m.is_active = 1`).all() as any[];
  const result = models.map(m => {
    const latest = db.prepare('SELECT * FROM llm_checks WHERE model_id = ? ORDER BY timestamp DESC LIMIT 1').get(m.id) as any;
    const recentChecks = db.prepare('SELECT is_available, latency_ms, timestamp FROM llm_checks WHERE model_id = ? AND timestamp >= ? ORDER BY timestamp ASC').all(m.id, since) as any[];
    const totalChecks = recentChecks.length;
    const successChecks = recentChecks.filter((c: any) => c.is_available === 1).length;
    return { id: m.id, model_name: m.model_name, display_name: m.display_name, provider_name: m.provider_name, provider_type: m.provider_type, provider_id: m.provider_id, check_interval: m.check_interval, latest_check: latest || null, availability: totalChecks > 0 ? parseFloat(((successChecks / totalChecks) * 100).toFixed(2)) : 0, total_checks: totalChecks, error_checks: totalChecks - successChecks, recent_history: recentChecks };
  });
  res.json(result);
});

export default router;
