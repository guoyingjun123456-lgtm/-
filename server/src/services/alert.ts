import { getDb } from '../db/database.js';

interface AlertPayload {
  type: 'down' | 'recovery';
  provider_name: string;
  provider_type: string;
  model_name: string;
  error_msg?: string | null;
  latency_ms?: number;
  duration_seconds?: number;
  timestamp: string;
}

async function sendWebhook(url: string, payload: AlertPayload): Promise<void> {
  const emoji = payload.type === 'down' ? '🔴' : '🟢';
  const title = payload.type === 'down'
    ? `${emoji} [告警] ${payload.provider_name} 服务异常`
    : `${emoji} [恢复] ${payload.provider_name} 服务已恢复`;

  const body = {
    title,
    provider: payload.provider_name,
    type: payload.provider_type,
    model: payload.model_name,
    status: payload.type === 'down' ? '异常' : '正常',
    error: payload.error_msg || null,
    latency_ms: payload.latency_ms,
    duration_seconds: payload.duration_seconds,
    timestamp: payload.timestamp,
    // 飞书/企微 webhook 兼容格式
    msg_type: 'text',
    content: { text: payload.type === 'down'
      ? `${title}\n模型: ${payload.model_name}\n错误: ${payload.error_msg || '未知'}`
      : `${title}\n模型: ${payload.model_name}\n宕机时长: ${payload.duration_seconds}s`
    },
  };

  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}

export async function sendAlert(payload: AlertPayload): Promise<void> {
  const db = getDb();
  const configs = db.prepare(
    "SELECT * FROM alert_configs WHERE is_active = 1"
  ).all() as any[];

  for (const cfg of configs) {
    try {
      await sendWebhook(cfg.url, payload);
    } catch (err: any) {
      console.error(`告警发送失败 [${cfg.name}]:`, err.message);
    }
  }
}
