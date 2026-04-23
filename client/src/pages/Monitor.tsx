import { useEffect, useState, useCallback } from 'react';
import { get } from '../lib/api';
import { useSSE } from '../hooks/useSSE';
import MonitorCard from '../components/MonitorCard';
import OverviewBar from '../components/OverviewBar';

const TIME_RANGES = [
  { label: '90 分钟', hours: 1.5 },
  { label: '24 小时', hours: 24 },
  { label: '3 天', hours: 72 },
];

export default function Monitor({ onConnectionChange }: { onConnectionChange: (c: boolean) => void }) {
  const [providers, setProviders] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [hours, setHours] = useState(1.5);

  const fetchData = useCallback(() => {
    get(`/api/llm/providers?hours=${hours}`).then(setProviders).catch(console.error);
    get('/api/llm/overview').then(setOverview).catch(console.error);
  }, [hours]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const connected = useSSE('/api/stream', useCallback((event: string) => {
    if (event === 'llm.check') fetchData();
  }, [fetchData]));

  useEffect(() => { onConnectionChange(connected); }, [connected, onConnectionChange]);

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <OverviewBar data={overview} />

      <div className="max-w-3xl mx-auto px-5 py-6">
        {/* 时间范围 */}
        <div className="flex items-center justify-between mb-5">
          <span className="text-sm font-semibold text-gray-700">渠道状态</span>
          <div className="flex gap-0.5 bg-gray-100 rounded-xl p-1">
            {TIME_RANGES.map(r => (
              <button
                key={r.hours}
                onClick={() => setHours(r.hours)}
                className={`px-3.5 py-1 rounded-lg text-xs font-medium transition-all duration-200 ${
                  hours === r.hours
                    ? 'bg-white text-indigo-600 shadow-sm font-semibold'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {providers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-28 text-center fade-in">
            <div className="w-20 h-20 mb-5 rounded-3xl bg-gradient-to-br from-indigo-50 to-blue-100 flex items-center justify-center">
              <svg className="w-10 h-10 text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-base font-semibold text-gray-500">暂无监控数据</p>
            <p className="text-sm text-gray-400 mt-1.5">请通过后台添加 LLM 服务商和模型</p>
          </div>
        ) : (
          <div className="space-y-3 fade-in">
            {providers.map(p => <MonitorCard key={p.id} model={p} onChecked={fetchData} />)}
          </div>
        )}
      </div>
    </div>
  );
}
