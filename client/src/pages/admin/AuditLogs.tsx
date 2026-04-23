import { useState, useEffect, useMemo } from 'react';

interface AuditLog {
  id: number;
  action: string;
  resource_type: string;
  resource_id: number | null;
  new_value: string;
  changed_by: string;
  timestamp: string;
}

// ── 饼图 ──────────────────────────────────────────────
const PIE_COLORS = ['#6366f1', '#22d3ee', '#34d399', '#f59e0b', '#f87171', '#a78bfa', '#fb923c'];

function PieChart({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) return <div className="flex items-center justify-center h-40 text-gray-300 text-sm">暂无数据</div>;

  const R = 60, CX = 80, CY = 80;
  let startAngle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const angle = (d.value / total) * 2 * Math.PI;
    const x1 = CX + R * Math.cos(startAngle);
    const y1 = CY + R * Math.sin(startAngle);
    const x2 = CX + R * Math.cos(startAngle + angle);
    const y2 = CY + R * Math.sin(startAngle + angle);
    const large = angle > Math.PI ? 1 : 0;
    const path = `M${CX},${CY} L${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 ${large},1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
    startAngle += angle;
    return { path, color: PIE_COLORS[i % PIE_COLORS.length], ...d };
  });

  return (
    <div className="flex items-center gap-6">
      <svg width={160} height={160} viewBox="0 0 160 160">
        <circle cx={CX} cy={CY} r={R} fill="#f9fafb" />
        {slices.map((s, i) => <path key={i} d={s.path} fill={s.color} stroke="white" strokeWidth="1.5" />)}
        <circle cx={CX} cy={CY} r={30} fill="white" />
        <text x={CX} y={CY - 5} textAnchor="middle" className="text-xs" fontSize="11" fill="#6b7280">总计</text>
        <text x={CX} y={CY + 10} textAnchor="middle" fontSize="14" fontWeight="700" fill="#111827">{total}</text>
      </svg>
      <div className="flex flex-col gap-2">
        {slices.map((s, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: s.color }} />
            <span className="text-gray-600">{s.label}</span>
            <span className="ml-auto pl-4 font-semibold text-gray-800">{s.value}</span>
            <span className="text-gray-400 text-xs w-10 text-right">{((s.value / total) * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 趋势柱状图 ────────────────────────────────────────
function TrendChart({ data }: { data: { date: string; count: number }[] }) {
  const max = Math.max(...data.map(d => d.count), 1);
  const W = 480, H = 100, PAD_L = 28, PAD_B = 24, BAR_W = Math.min(28, (W - PAD_L) / data.length - 4);

  if (data.length === 0) return <div className="flex items-center justify-center h-32 text-gray-300 text-sm">暂无数据</div>;

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H + PAD_B}`} className="overflow-visible">
      {/* Y 轴参考线 */}
      {[0, 0.5, 1].map(r => (
        <line key={r} x1={PAD_L} y1={H - r * H} x2={W} y2={H - r * H}
          stroke="#f3f4f6" strokeWidth="1" />
      ))}
      {[0, Math.round(max / 2), max].map((v, i) => (
        <text key={i} x={PAD_L - 4} y={H - (v / max) * H + 4}
          textAnchor="end" fontSize="9" fill="#9ca3af">{v}</text>
      ))}
      {/* 柱子 */}
      {data.map((d, i) => {
        const barH = Math.max(2, (d.count / max) * H);
        const x = PAD_L + i * ((W - PAD_L) / data.length) + ((W - PAD_L) / data.length - BAR_W) / 2;
        const y = H - barH;
        const label = d.date.slice(5); // MM-DD
        return (
          <g key={i}>
            <rect x={x} y={y} width={BAR_W} height={barH} rx="3"
              fill={d.count > 0 ? '#6366f1' : '#e5e7eb'} opacity="0.85" />
            {d.count > 0 && (
              <text x={x + BAR_W / 2} y={y - 3} textAnchor="middle" fontSize="9" fill="#6366f1" fontWeight="600">
                {d.count}
              </text>
            )}
            <text x={x + BAR_W / 2} y={H + PAD_B - 6} textAnchor="middle" fontSize="9" fill="#9ca3af">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── 主组件 ────────────────────────────────────────────
const ACTION_COLORS: Record<string, string> = {
  POST: 'bg-green-100 text-green-700',
  PUT: 'bg-blue-100 text-blue-700',
  DELETE: 'bg-red-100 text-red-600',
};

const RESOURCE_LABELS: Record<string, string> = {
  llm_provider: '服务商',
  llm_model: '模型',
  company: '公司',
  invoice: '发票',
  document: '文档',
  doc_category: '文档分类',
};

export default function AdminAuditLogs({ token }: { token: string }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState({ action: '', resource_type: '' });
  const PAGE_SIZE = 20;

  useEffect(() => {
    fetch('/api/admin/audit-logs?limit=500', {
      headers: { 'Authorization': `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => { setLogs(data.logs || []); setTotal(data.total || 0); })
      .catch(console.error);
  }, [token]);

  // 过滤后的日志
  const filtered = useMemo(() => logs.filter(l =>
    (!filter.action || l.action === filter.action) &&
    (!filter.resource_type || l.resource_type === filter.resource_type)
  ), [logs, filter]);

  const pageData = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  // 饼图数据：按资源类型
  const pieData = useMemo(() => {
    const counts: Record<string, number> = {};
    logs.forEach(l => { counts[l.resource_type] = (counts[l.resource_type] || 0) + 1; });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ label: RESOURCE_LABELS[k] || k, value: v }));
  }, [logs]);

  // 趋势数据：最近 14 天
  const trendData = useMemo(() => {
    const days: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      days[d] = 0;
    }
    logs.forEach(l => {
      const d = l.timestamp.slice(0, 10);
      if (d in days) days[d]++;
    });
    return Object.entries(days).map(([date, count]) => ({ date, count }));
  }, [logs]);

  // 操作分布
  const actionDist = useMemo(() => {
    const counts: Record<string, number> = {};
    logs.forEach(l => { counts[l.action] = (counts[l.action] || 0) + 1; });
    return counts;
  }, [logs]);

  const resourceTypes = [...new Set(logs.map(l => l.resource_type))];
  const actions = [...new Set(logs.map(l => l.action))];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">审计日志</h2>
        <span className="text-sm text-gray-400">共 {total} 条记录</span>
      </div>

      {/* 汇总卡片 */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: '总操作', value: total, color: 'text-gray-800' },
          { label: '新建', value: actionDist['POST'] || 0, color: 'text-green-600' },
          { label: '修改', value: actionDist['PUT'] || 0, color: 'text-blue-600' },
          { label: '删除', value: actionDist['DELETE'] || 0, color: 'text-red-500' },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-gray-400 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* 图表区 */}
      <div className="grid grid-cols-2 gap-4">
        {/* 趋势图 */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-4">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">14 天操作趋势</h3>
          <TrendChart data={trendData} />
        </div>
        {/* 饼图 */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-4">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">资源类型分布</h3>
          <PieChart data={pieData} />
        </div>
      </div>

      {/* 过滤器 */}
      <div className="flex gap-3">
        <select value={filter.action} onChange={e => { setFilter(f => ({ ...f, action: e.target.value })); setPage(0); }}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-300">
          <option value="">全部操作</option>
          {actions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={filter.resource_type} onChange={e => { setFilter(f => ({ ...f, resource_type: e.target.value })); setPage(0); }}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-300">
          <option value="">全部资源</option>
          {resourceTypes.map(r => <option key={r} value={r}>{RESOURCE_LABELS[r] || r}</option>)}
        </select>
        {(filter.action || filter.resource_type) && (
          <button onClick={() => { setFilter({ action: '', resource_type: '' }); setPage(0); }}
            className="text-sm text-gray-400 hover:text-gray-600 px-2">
            ✕ 清除筛选
          </button>
        )}
        <span className="ml-auto text-sm text-gray-400 self-center">筛选结果 {filtered.length} 条</span>
      </div>

      {/* 详细表格 */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs border-b border-gray-100">
            <tr>
              <th className="px-4 py-3 text-left font-medium">时间</th>
              <th className="px-4 py-3 text-center font-medium">操作</th>
              <th className="px-4 py-3 text-left font-medium">资源类型</th>
              <th className="px-4 py-3 text-left font-medium">资源 ID</th>
              <th className="px-4 py-3 text-left font-medium">操作人</th>
              <th className="px-4 py-3 text-left font-medium">详情</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {pageData.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-12 text-gray-400">暂无记录</td></tr>
            ) : pageData.map(log => (
              <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-xs">{log.timestamp}</td>
                <td className="px-4 py-3 text-center">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ACTION_COLORS[log.action] || 'bg-gray-100 text-gray-600'}`}>
                    {log.action}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-700">{RESOURCE_LABELS[log.resource_type] || log.resource_type}</td>
                <td className="px-4 py-3 text-gray-400">#{log.resource_id ?? '–'}</td>
                <td className="px-4 py-3 text-gray-600">{log.changed_by}</td>
                <td className="px-4 py-3 text-gray-400 text-xs max-w-xs truncate" title={log.new_value}>{log.new_value || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50">
            <span className="text-xs text-gray-400">第 {page + 1} / {totalPages} 页</span>
            <div className="flex gap-1">
              <button disabled={page === 0} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1 text-xs rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-white transition">上一页</button>
              <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 text-xs rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-white transition">下一页</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
