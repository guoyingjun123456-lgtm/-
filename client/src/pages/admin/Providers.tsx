import { useState, useEffect } from 'react';
import { get, post, put, del } from '../../lib/api';

interface Provider {
  id: number;
  name: string;
  type: string;
  base_url: string;
  is_active: number;
  check_interval: number;
}

const emptyForm = { name: '', type: '', api_key: '', base_url: '', check_interval: 60, models: '' };

const DEFAULT_URLS: Record<string, string> = {
  openai: 'https://api.openai.com',
  gpt: 'https://api.openai.com',
  claude: 'https://api.anthropic.com',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com',
  google: 'https://generativelanguage.googleapis.com',
};

const DEFAULT_URL_VALUES = new Set(Object.values(DEFAULT_URLS));

export default function AdminProviders({ token }: { token: string }) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [models, setModels] = useState<Record<number, any[]>>({});
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [addModelFor, setAddModelFor] = useState<number | null>(null);
  const [modelName, setModelName] = useState('');

  const fetchAll = async () => {
    try {
      const [pData, mData] = await Promise.all([
        get('/api/admin/llm/providers', token),
        get('/api/llm/models'),
      ]);
      setProviders(pData);
      const grouped: Record<number, any[]> = {};
      for (const m of mData) {
        if (!grouped[m.provider_id]) grouped[m.provider_id] = [];
        grouped[m.provider_id].push(m);
      }
      setModels(grouped);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const modelList = form.models.split(',').map(s => s.trim()).filter(Boolean).map(n => ({ model_name: n }));
      await post('/api/admin/llm/providers', {
        name: form.name,
        type: form.type || 'openai',
        api_key: form.api_key,
        base_url: form.base_url.replace(/\/+$/, ''),
        check_interval: form.check_interval,
        models: modelList,
      }, token);
      setShowForm(false);
      setForm(emptyForm);
      fetchAll();
    } catch (e: any) {
      setError('添加失败: ' + e.message);
    }
  };

  const handleAddModel = async (providerId: number) => {
    if (!modelName.trim()) return;
    try {
      await post('/api/admin/llm/models', { provider_id: providerId, model_name: modelName.trim() }, token);
      setAddModelFor(null);
      setModelName('');
      fetchAll();
    } catch (e: any) {
      setError('添加模型失败: ' + e.message);
    }
  };

  const handleToggle = async (p: Provider) => {
    try {
      await put(`/api/admin/llm/providers/${p.id}`, { is_active: !p.is_active }, token);
      fetchAll();
    } catch (e: any) { setError(e.message); }
  };

  const handleDeleteProvider = async (id: number) => {
    if (!confirm('确认删除？')) return;
    try {
      await del(`/api/admin/llm/providers/${id}`, token);
      fetchAll();
    } catch (e: any) { setError(e.message); }
  };

  const handleDeleteModel = async (id: number) => {
    try {
      await del(`/api/admin/llm/models/${id}`, token);
      fetchAll();
    } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">LLM 服务商</h2>
        <button onClick={() => setShowForm(!showForm)} className="bg-blue-600 text-white px-4 py-1.5 rounded-lg text-sm hover:bg-blue-700">
          {showForm ? '取消' : '+ 添加'}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg px-4 py-2 flex justify-between">
          {error}
          <button onClick={() => setError('')}>&times;</button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleAdd} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-gray-500 mb-1">名称</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" placeholder="如 DeepSeek" required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">类型 (openai / claude / gemini / 自定义)</label>
              <input value={form.type} onChange={e => {
                const t = e.target.value;
                const autoUrl = DEFAULT_URLS[t.toLowerCase()];
                const shouldFill = autoUrl && (form.base_url === '' || DEFAULT_URL_VALUES.has(form.base_url));
                setForm({ ...form, type: t, base_url: shouldFill ? autoUrl : form.base_url });
              }}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" placeholder="openai" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">API Key</label>
              <input value={form.api_key} onChange={e => setForm({ ...form, api_key: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" placeholder="sk-..." required />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Base URL</label>
              <input value={form.base_url} onChange={e => setForm({ ...form, base_url: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" placeholder="https://your-proxy.com（/v1 会自动补全）" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">检测间隔 (秒)</label>
              <input type="number" value={form.check_interval} onChange={e => setForm({ ...form, check_interval: parseInt(e.target.value) || 60 })}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">模型 (逗号分隔)</label>
              <input value={form.models} onChange={e => setForm({ ...form, models: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-1.5" placeholder="gpt-4o, gpt-3.5-turbo" />
            </div>
          </div>
          <button type="submit" className="bg-blue-600 text-white px-5 py-1.5 rounded-lg text-sm hover:bg-blue-700">保存</button>
        </form>
      )}

      {providers.length === 0 ? (
        <div className="text-center py-12 text-gray-400 text-sm">暂无服务商</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {providers.map(p => (
            <div key={p.id} className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-xs text-gray-400">{p.type}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${p.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {p.is_active ? '启用' : '禁用'}
                  </span>
                </div>
                <div className="flex gap-3 text-xs">
                  <button onClick={() => { setAddModelFor(p.id); setModelName(''); }} className="text-blue-500 hover:text-blue-700">+ 模型</button>
                  <button onClick={() => handleToggle(p)} className="text-orange-500 hover:text-orange-700">{p.is_active ? '禁用' : '启用'}</button>
                  <button onClick={() => handleDeleteProvider(p.id)} className="text-red-500 hover:text-red-700">删除</button>
                </div>
              </div>

              {p.base_url && <div className="text-xs text-gray-400 mt-1">{p.base_url} · {p.check_interval}s</div>}

              {/* 模型标签 */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(models[p.id] || []).map((m: any) => (
                  <span key={m.id} className="inline-flex items-center gap-1 text-xs bg-gray-100 rounded px-2 py-0.5">
                    {m.model_name}
                    <button onClick={() => handleDeleteModel(m.id)} className="text-gray-400 hover:text-red-500">&times;</button>
                  </span>
                ))}

                {addModelFor === p.id && (
                  <span className="inline-flex items-center gap-1">
                    <input
                      value={modelName}
                      onChange={e => setModelName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddModel(p.id); } if (e.key === 'Escape') setAddModelFor(null); }}
                      autoFocus
                      placeholder="模型名称"
                      className="text-xs border border-blue-300 rounded px-2 py-0.5 w-36 focus:outline-none focus:ring-1 focus:ring-blue-400"
                    />
                    <button onClick={() => handleAddModel(p.id)} className="text-xs text-blue-500 hover:text-blue-700">✓</button>
                    <button onClick={() => setAddModelFor(null)} className="text-xs text-gray-400 hover:text-gray-600">&times;</button>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
