import { NavLink } from 'react-router-dom';

const tabs = [
  { to: '/', label: '监控' },
  { to: '/invoices', label: '发票' },
  { to: '/docs', label: '文档' },
];

export default function Header({ connected }: { connected: boolean }) {
  return (
    <header className="bg-white/80 backdrop-blur-md border-b border-gray-100 px-6 flex items-center justify-between h-14 sticky top-0 z-20">
      <div className="flex items-center gap-8">
        {/* Logo */}
        <div className="flex items-center gap-2.5 select-none">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 flex items-center justify-center shadow-sm shadow-blue-200">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18" />
            </svg>
          </div>
          <span className="font-bold text-gray-900 tracking-tight">API Monitor</span>
        </div>

        {/* Nav */}
        <nav className="flex h-14">
          {tabs.map(tab => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                `flex items-center px-4 text-sm font-medium border-b-2 transition-all duration-200 ${
                  isActive
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-200'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* 连接状态 */}
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-50 border border-gray-100">
        <span className={`w-1.5 h-1.5 rounded-full pulse-dot ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
        <span className="text-xs font-medium text-gray-500">{connected ? '实时同步' : '连接中'}</span>
      </div>
    </header>
  );
}
