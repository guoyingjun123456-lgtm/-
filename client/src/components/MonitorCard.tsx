import { useState } from 'react';
import StatusTimeline from './StatusTimeline';

interface ProviderData {
  id: number;
  provider_name: string;
  provider_type: string;
  check_interval: number;
  availability: number;
  total_checks: number;
  error_checks: number;
  p95_latency: number;
  latest_check: { is_available: number; latency_ms: number; error_msg: string | null; timestamp: string } | null;
  recent_history: { is_available: number; latency_ms: number; timestamp: string }[];
  last_outage: { started_at: string; recovered_at: string | null; duration_seconds: number | null } | null;
}

function timeSince(ts: string): string {
  const d = Math.floor((Date.now() - new Date(ts + 'Z').getTime()) / 1000);
  if (d < 60) return `${d}s 前`;
  if (d < 3600) return `${Math.floor(d / 60)}min 前`;
  if (d < 86400) return `${Math.floor(d / 3600)}h 前`;
  return `${Math.floor(d / 86400)}d 前`;
}

function fmtDuration(s: number) {
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  return `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}min`;
}

function getGrade(avail: number, has: boolean) {
  if (!has) return { l: '–', c: 'text-gray-400', bg: 'bg-gray-50', border: 'border-gray-200' };
  if (avail >= 99.9) return { l: 'A+', c: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
  if (avail >= 99)   return { l: 'A',  c: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
  if (avail >= 95)   return { l: 'B',  c: 'text-blue-600',    bg: 'bg-blue-50',    border: 'border-blue-200' };
  if (avail >= 80)   return { l: 'C',  c: 'text-amber-600',   bg: 'bg-amber-50',   border: 'border-amber-200' };
  if (avail >= 50)   return { l: 'D',  c: 'text-orange-600',  bg: 'bg-orange-50',  border: 'border-orange-200' };
  return { l: 'F', c: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200' };
}

function Sparkline({ history }: { history: ProviderData['recent_history'] }) {
  const W = 88, H = 34, P = 3;
  const pts = history.filter(c => c.is_available === 1).slice(-30);
  if (pts.length < 2) return (
    <div style={{ width: W, height: H }} className="flex items-center justify-center">
      <span className="text-[10px] text-gray-300">无数据</span>
    </div>
  );
  const lats = pts.map(p => p.latency_ms);
  const mn = Math.min(...lats), mx = Math.max(...lats), rng = mx - mn || 1;
  const coords = pts.map((p, i): [number, number] => [
    P + (i / (pts.length - 1)) * (W - P * 2),
    P + (1 - (p.latency_ms - mn) / rng) * (H - P * 2),
  ]);
  const line = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords.at(-1)![0].toFixed(1)},${H} L${coords[0][0].toFixed(1)},${H} Z`;
  const half = Math.floor(pts.length / 2);
  const improving = lats.slice(half).reduce((a, b) => a + b, 0) / (pts.length - half)
    <= lats.slice(0, half).reduce((a, b) => a + b, 0) / half;
  const stroke = improving ? '#10b981' : '#f87171';
  const fill   = improving ? '#d1fae5' : '#fee2e2';
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <path d={area} fill={fill} opacity="0.6" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={coords.at(-1)![0]} cy={coords.at(-1)![1]} r="2.5" fill={stroke} />
    </svg>
  );
}

function Stat({ label, value, sub, color = 'text-gray-800' }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="min-w-0">
      <div className={`text-[15px] font-bold leading-tight ${color}`}>
        {value}{sub && <span className="text-xs font-normal text-gray-400 ml-0.5">{sub}</span>}
      </div>
      <div className="text-[10px] text-gray-400 mt-0.5 tracking-wide">{label}</div>
    </div>
  );
}

export default function MonitorCard({ model, onChecked }: { model: ProviderData; onChecked?: () => void }) {
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(false);

  const lc = model.latest_check;
  const ok = lc?.is_available === 1;
  const noData = lc === null;
  const grade = getGrade(model.availability, model.total_checks > 0);
  const success = model.total_checks - model.error_checks;
  const availColor = model.availability >= 95 ? 'text-emerald-600'
    : model.availability >= 80 ? 'text-amber-500'
    : model.availability >= 50 ? 'text-orange-500' : 'text-red-500';

  const leftBorder = noData ? '#e5e7eb' : ok ? '#10b981' : '#f87171';

  const handleCheck = async () => {
    if (cooldown || checking) return;
    setChecking(true);
    try {
      await fetch(`/api/llm/providers/${model.id}/check`, { method: 'POST' });
      setCooldown(true);
      setTimeout(() => setCooldown(false), 15000);
      setTimeout(() => onChecked?.(), 2500);
    } catch {}
    setChecking(false);
  };

  return (
    <div
      className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden"
      style={{ borderLeft: `4px solid ${leftBorder}` }}
    >
      <div className="px-5 py-4">
        {/* 标题行 */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-gray-900 text-[15px] leading-tight">{model.provider_name}</h3>
              <span className="text-[10px] font-semibold text-gray-400 bg-gray-100 rounded-full px-2 py-0.5 uppercase tracking-widest">
                {model.provider_type}
              </span>
            </div>
            {lc && <p className="text-xs text-gray-400 mt-1">{timeSince(lc.timestamp)}</p>}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleCheck} disabled={checking || cooldown}
              className={`text-xs px-3 py-1 rounded-full border font-medium transition-all ${
                checking ? 'border-blue-200 text-blue-400 bg-blue-50'
                : cooldown ? 'border-gray-100 text-gray-300 cursor-not-allowed'
                : 'border-gray-200 text-gray-500 hover:border-indigo-300 hover:text-indigo-500 hover:bg-indigo-50'
              }`}
            >
              {checking ? '检测中…' : '⟳ 检测'}
            </button>

            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
              noData ? 'bg-gray-50 text-gray-400 border-gray-200'
              : ok ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
              : 'bg-red-50 text-red-500 border-red-200'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${noData ? 'bg-gray-300' : ok ? 'bg-emerald-400 pulse-dot' : 'bg-red-400'}`} />
              {noData ? '未检测' : ok ? '正常' : '异常'}
            </span>
          </div>
        </div>

        {/* 指标区 */}
        <div className="flex items-center gap-3 mb-4">
          {/* 评分块 */}
          <div className={`w-14 h-14 rounded-2xl border ${grade.bg} ${grade.border} flex flex-col items-center justify-center flex-shrink-0`}>
            <span className={`text-2xl font-black leading-none ${grade.c}`}>{grade.l}</span>
            <span className="text-[9px] text-gray-400 mt-0.5 tracking-wide">评分</span>
          </div>

          <div className="w-px h-10 bg-gray-100 flex-shrink-0" />

          {/* 数字指标 */}
          <div className="flex gap-5 flex-1 min-w-0">
            <Stat label="最新延迟" value={lc?.latency_ms ?? 0} sub="ms" />
            <Stat label="P95 延迟" value={model.p95_latency} sub="ms" color="text-gray-600" />
            <Stat label="可用率" value={`${model.availability.toFixed(1)}%`} color={availColor} />
            <Stat label="成功/总计" value={success} sub={`/${model.total_checks}`} />
          </div>

          <div className="w-px h-10 bg-gray-100 flex-shrink-0" />

          {/* 折线图 */}
          <div className="flex flex-col items-center flex-shrink-0">
            <Sparkline history={model.recent_history} />
            <span className="text-[9px] text-gray-300 tracking-wide mt-0.5">延迟趋势</span>
          </div>
        </div>

        {/* 最近故障 */}
        {model.last_outage && (
          <div className={`flex items-center gap-2 text-xs rounded-xl px-3 py-2 mb-3 ${
            model.last_outage.recovered_at
              ? 'bg-amber-50 text-amber-700 border border-amber-100'
              : 'bg-red-50 text-red-600 border border-red-100'
          }`}>
            <span>{model.last_outage.recovered_at ? '⚠' : '🔴'}</span>
            {model.last_outage.recovered_at
              ? <>上次故障 {timeSince(model.last_outage.started_at)} · 持续 <b>{fmtDuration(model.last_outage.duration_seconds!)}</b></>
              : <b>故障进行中（始于 {timeSince(model.last_outage.started_at)}）</b>
            }
          </div>
        )}

        {/* 错误信息 */}
        {!ok && lc?.error_msg && (
          <div className="text-[11px] text-red-400 bg-red-50 border border-red-100 rounded-xl px-3 py-2 mb-3 truncate" title={lc.error_msg}>
            {lc.error_msg}
          </div>
        )}

        {/* 时间轴 */}
        <StatusTimeline checks={model.recent_history} />
      </div>
    </div>
  );
}
