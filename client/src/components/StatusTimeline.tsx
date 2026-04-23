interface Check {
  is_available: number;
  latency_ms: number;
  timestamp: string;
}

export default function StatusTimeline({ checks }: { checks: Check[] }) {
  return (
    <div>
      <div className="flex gap-[2px]" style={{ height: 24 }}>
        {checks.length === 0 ? (
          Array.from({ length: 60 }).map((_, i) => (
            <div key={i} className="flex-1 rounded-sm bg-gray-100" />
          ))
        ) : (
          checks.map((c, i) => (
            <div
              key={i}
              title={`${c.timestamp}  ${c.latency_ms}ms  ${c.is_available ? '正常' : '异常'}`}
              className={`flex-1 rounded-sm cursor-default transition-opacity hover:opacity-80 ${
                c.is_available ? 'bg-green-400' : 'bg-red-400'
              }`}
            />
          ))
        )}
      </div>
      <div className="flex justify-between text-[10px] text-gray-300 mt-1 px-0.5">
        <span>过去</span>
        <span>现在</span>
      </div>
    </div>
  );
}
