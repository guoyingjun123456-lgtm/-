import { getDb } from '../db/database.js';
import { decrypt } from '../utils/crypto.js';
import { broadcast } from './sse.js';
import { sendAlert } from './alert.js';

interface ProviderModel {
  model_id: number;
  model_name: string;
  provider_id: number;
  provider_type: string;
  provider_name: string;
  api_key_encrypted: string;
  base_url: string;
  check_interval: number;
}

const activeTimers: Map<number, ReturnType<typeof setInterval>> = new Map();
// 每个 model 上次的健康状态（undefined = 未知）
const lastKnownState: Map<number, boolean> = new Map();

function normalizeBaseUrl(url: string, type: string): string {
  const base = url.replace(/\/+$/, '');
  if (/\/v\d+(beta)?(\b|$)/i.test(base)) return base;
  return base + (type === 'gemini' ? '/v1beta' : '/v1');
}

async function checkModel(model: ProviderModel): Promise<void> {
  const startTime = Date.now();
  let isAvailable = false;
  let latencyMs = 0;
  let statusCode = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let errorMsg: string | null = null;

  try {
    const apiKey = decrypt(model.api_key_encrypted);
    const testPrompt = '请回复 OK';
    const baseUrl = normalizeBaseUrl(model.base_url, model.provider_type);
    let url: string;
    let headers: Record<string, string>;
    let body: string;

    switch (model.provider_type) {
      case 'openai':
        url = `${baseUrl}/chat/completions`;
        headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };
        body = JSON.stringify({ model: model.model_name, messages: [{ role: 'user', content: testPrompt }], max_tokens: 10 });
        break;

      case 'claude':
        url = `${baseUrl}/messages`;
        headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' };
        body = JSON.stringify({ model: model.model_name, max_tokens: 10, messages: [{ role: 'user', content: testPrompt }] });
        break;

      case 'gemini':
        url = `${baseUrl}/models/${model.model_name}:generateContent?key=${apiKey}`;
        headers = { 'Content-Type': 'application/json' };
        body = JSON.stringify({ contents: [{ parts: [{ text: testPrompt }] }], generationConfig: { maxOutputTokens: 10 } });
        break;

      default:
        url = `${baseUrl}/chat/completions`;
        headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };
        body = JSON.stringify({ model: model.model_name, messages: [{ role: 'user', content: testPrompt }], max_tokens: 10 });
        break;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    const response = await fetch(url, { method: 'POST', headers, body, signal: controller.signal });
    clearTimeout(timeout);

    latencyMs = Date.now() - startTime;
    statusCode = response.status;

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        errorMsg = `Base URL 返回了非 JSON 响应，请检查地址是否正确`;
      } else {
        const data = await response.json();
        isAvailable = true;
        if (model.provider_type === 'openai' && data.usage) {
          inputTokens = data.usage.prompt_tokens || 0;
          outputTokens = data.usage.completion_tokens || 0;
        } else if (model.provider_type === 'claude' && data.usage) {
          inputTokens = data.usage.input_tokens || 0;
          outputTokens = data.usage.output_tokens || 0;
        }
      }
    } else {
      const text = await response.text();
      errorMsg = `HTTP ${statusCode}: ${text.slice(0, 200)}`;
    }
  } catch (err: any) {
    latencyMs = Date.now() - startTime;
    isAvailable = false;
    errorMsg = err.name === 'AbortError' ? '请求超时 (30s)' : err.message || '未知错误';
  }

  // 写入检测结果
  const db = getDb();
  db.prepare(`
    INSERT INTO llm_checks (model_id, is_available, latency_ms, status_code, input_tokens, output_tokens, error_msg)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(model.model_id, isAvailable ? 1 : 0, latencyMs, statusCode, inputTokens, outputTokens, errorMsg);

  // 状态变化检测
  const prev = lastKnownState.get(model.model_id);
  const nowTs = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (prev === undefined) {
    // 首次检测，仅记录状态
    lastKnownState.set(model.model_id, isAvailable);
  } else if (prev === true && !isAvailable) {
    // 正常 → 异常：开启故障事件
    lastKnownState.set(model.model_id, false);
    db.prepare(`
      INSERT INTO outage_events (provider_id, model_id, started_at) VALUES (?, ?, ?)
    `).run(model.provider_id, model.model_id, nowTs);

    sendAlert({
      type: 'down',
      provider_name: model.provider_name,
      provider_type: model.provider_type,
      model_name: model.model_name,
      error_msg: errorMsg,
      latency_ms: latencyMs,
      timestamp: nowTs,
    }).catch(() => {});

  } else if (prev === false && isAvailable) {
    // 异常 → 正常：关闭故障事件
    lastKnownState.set(model.model_id, true);
    const openEvent = db.prepare(`
      SELECT id, started_at FROM outage_events
      WHERE model_id = ? AND recovered_at IS NULL
      ORDER BY started_at DESC LIMIT 1
    `).get(model.model_id) as any;

    if (openEvent) {
      const duration = Math.round((Date.now() - new Date(openEvent.started_at + 'Z').getTime()) / 1000);
      db.prepare(`
        UPDATE outage_events SET recovered_at = ?, duration_seconds = ? WHERE id = ?
      `).run(nowTs, duration, openEvent.id);

      sendAlert({
        type: 'recovery',
        provider_name: model.provider_name,
        provider_type: model.provider_type,
        model_name: model.model_name,
        duration_seconds: duration,
        latency_ms: latencyMs,
        timestamp: nowTs,
      }).catch(() => {});
    }
  }

  // SSE 广播
  broadcast('llm.check', {
    model_id: model.model_id,
    provider_id: model.provider_id,
    model_name: model.model_name,
    provider_name: model.provider_name,
    provider_type: model.provider_type,
    is_available: isAvailable,
    latency_ms: latencyMs,
    status_code: statusCode,
    error_msg: errorMsg,
    timestamp: nowTs,
  });
}

export function startCheckers(): void {
  stopCheckers();

  const db = getDb();
  const models = db.prepare(`
    SELECT m.id as model_id, m.model_name, p.id as provider_id, p.type as provider_type,
      p.name as provider_name, p.api_key_encrypted, p.base_url, p.check_interval
    FROM llm_models m
    JOIN llm_providers p ON m.provider_id = p.id
    WHERE m.is_active = 1 AND p.is_active = 1
  `).all() as ProviderModel[];

  console.log(`🔍 启动 ${models.length} 个模型的定时检测`);

  for (const model of models) {
    const interval = (model.check_interval || 60) * 1000;
    checkModel(model).catch(err => console.error(`检测失败 [${model.model_name}]:`, err));
    const timer = setInterval(() => {
      checkModel(model).catch(err => console.error(`检测失败 [${model.model_name}]:`, err));
    }, interval);
    activeTimers.set(model.model_id, timer);
  }
}

export function stopCheckers(): void {
  for (const [, timer] of activeTimers) clearInterval(timer);
  activeTimers.clear();
}

export function restartCheckers(): void {
  console.log('🔄 重新加载检测器...');
  lastKnownState.clear();
  startCheckers();
}

export async function checkProviderNow(providerId: number): Promise<void> {
  const db = getDb();
  const models = db.prepare(`
    SELECT m.id as model_id, m.model_name, p.id as provider_id, p.type as provider_type,
      p.name as provider_name, p.api_key_encrypted, p.base_url, p.check_interval
    FROM llm_models m
    JOIN llm_providers p ON m.provider_id = p.id
    WHERE m.provider_id = ? AND m.is_active = 1 AND p.is_active = 1
  `).all(providerId) as ProviderModel[];

  await Promise.all(models.map(m => checkModel(m).catch(() => {})));
}
