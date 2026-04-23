import { useState } from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import { post } from '../../lib/api';
import AdminProviders from './Providers';
import AdminInvoices from './AdminInvoices';
import AdminDocs from './AdminDocs';
import AdminCompany from './AdminCompany';
import AdminAuditLogs from './AuditLogs';

function LoginForm({ onLogin }: { onLogin: (token: string) => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const data = await post('/api/admin/login', { username, password });
      localStorage.setItem('admin_token', data.token);
      onLogin(data.token);
    } catch {
      setError('用户名或密码错误');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-blue-500/10 blur-3xl" />
      </div>

      <form onSubmit={handleSubmit} className="relative w-96 space-y-5 fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/30 mb-4">
            <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white">管理后台</h1>
          <p className="text-slate-400 text-sm mt-1">API Monitor Admin</p>
        </div>

        {/* 表单卡片 */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 space-y-4 shadow-2xl">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-300 text-sm rounded-xl px-4 py-2.5 text-center">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">用户名</label>
            <input
              value={username} onChange={e => setUsername(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition"
              placeholder="admin"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">密码</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition"
              placeholder="••••••••" autoFocus
            />
          </div>
          <button
            type="submit" disabled={loading}
            className="w-full bg-gradient-to-r from-indigo-500 to-blue-500 text-white rounded-xl py-2.5 text-sm font-semibold hover:from-indigo-600 hover:to-blue-600 transition-all duration-200 shadow-lg shadow-indigo-500/25 disabled:opacity-60 mt-2"
          >
            {loading ? '登录中…' : '登 录'}
          </button>
        </div>
      </form>
    </div>
  );
}

const navItems = [
  { to: '/admin',          label: 'LLM 服务商', end: true,  icon: '⚡' },
  { to: '/admin/company',  label: '公司信息',   end: false, icon: '🏢' },
  { to: '/admin/invoices', label: '发票管理',   end: false, icon: '🧾' },
  { to: '/admin/docs',     label: '文档管理',   end: false, icon: '📄' },
  { to: '/admin/logs',     label: '审计日志',   end: false, icon: '📊' },
];

export default function Admin() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('admin_token'));

  if (!token) return <LoginForm onLogin={setToken} />;

  const logout = () => { localStorage.removeItem('admin_token'); setToken(null); };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex">
      {/* 侧边栏 */}
      <aside className="w-56 bg-white border-r border-gray-100 flex flex-col fixed h-full z-10 shadow-sm">
        {/* Logo */}
        <div className="px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-500 flex items-center justify-center">
              <span className="text-white text-xs font-bold">A</span>
            </div>
            <div>
              <div className="text-sm font-bold text-gray-900">管理后台</div>
              <div className="text-[10px] text-gray-400">Admin Panel</div>
            </div>
          </div>
        </div>

        {/* 导航 */}
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {navItems.map(item => (
            <NavLink
              key={item.to} to={item.to} end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* 底部操作 */}
        <div className="px-3 py-4 border-t border-gray-100 space-y-1">
          <NavLink to="/" className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition">
            <span>↗</span> 查看前台
          </NavLink>
          <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-red-500 hover:bg-red-50 transition text-left">
            <span>⎋</span> 退出登录
          </button>
        </div>
      </aside>

      {/* 主内容 */}
      <main className="ml-56 flex-1 p-7 min-h-screen">
        <div className="max-w-4xl">
          <Routes>
            <Route path="/"        element={<AdminProviders token={token} />} />
            <Route path="/company" element={<AdminCompany   token={token} />} />
            <Route path="/invoices"element={<AdminInvoices  token={token} />} />
            <Route path="/docs"    element={<AdminDocs      token={token} />} />
            <Route path="/logs"    element={<AdminAuditLogs token={token} />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
