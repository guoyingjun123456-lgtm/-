interface OverviewData {
  total_models: number;
  available: number;
  unavailable: number;
  avg_latency_ms: number;
  success_rate: number;
  check_interval: number;
}

export default function OverviewBar({ data }: { data: OverviewData | null }) {
  if (!data) return (
    <div className="border-b border-gray-100 bg-white px-6 py-4 flex gap-6">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-10 w-28 rounded-lg bg-gray-100 animate-pulse" />
      ))}
    </div>
  );

  const rate = data.success_rate;
  const rateColor = rate >= 95 ? 'text-emerald-600' : rate >= 80 ? 'text-amber-500' : 'text-red-500';
  const rateBg   = rate >= 95 ? 'bg-emerald-50' : rate >= 80 ? 'bg-amber-50' : 'bg-red-50';

  return (
    <div className="border-b border-gray-100 bg-white px-6 py-3 flex items-center gap-2 overflow-x-auto">
      {/* 渠道总数 */}
      <Pill
        label="监测渠道"
        value={String(data.total_models)}
        bg="bg-indigo-50" text="text-indigo-700"
        icon={<GridIcon />}
      />
      <Divider />

      {/* 正常 */}
      <Pill
        label="正常"
        value={String(data.available)}
        bg="bg-emerald-50" text="text-emerald-700"
        icon={<span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot inline-block" />}
      />
      {/* 异常 */}
      <Pill
        label="异常"
        value={String(data.unavailable)}
        bg="bg-red-50" text="text-red-600"
        icon={<span className="w-2 h-2 rounded-full bg-red-400 inline-block" />}
      />
      <Divider />

      {/* 均值延迟 */}
      <Pill
        label="均值延迟"
        value={`${data.avg_latency_ms} ms`}
        bg="bg-slate-50" text="text-slate-700"
        icon={<ClockIcon />}
      />

      {/* 成功率 */}
      <Pill
        label="成功率"
        value={`${rate}%`}
        bg={rateBg} text={rateColor}
        icon={<ChartIcon />}
      />

      {/* 间隔 */}
      <div className="ml-auto text-xs text-gray-400 whitespace-nowrap flex items-center gap-1">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        每 {data.check_interval}s 检测
      </div>
    </div>
  );
}

function Pill({ label, value, bg, text, icon }: { label: string; value: string; bg: string; text: string; icon: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${bg} whitespace-nowrap`}>
      <span className="text-sm">{icon}</span>
      <div className="flex items-baseline gap-1.5">
        <span className={`font-bold text-sm ${text}`}>{value}</span>
        <span className="text-xs text-gray-400">{label}</span>
      </div>
    </div>
  );
}

function Divider() {
  return <div className="w-px h-5 bg-gray-100 flex-shrink-0 mx-1" />;
}

function GridIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-current opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  );
}
