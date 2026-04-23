import { useState, useEffect, useRef } from 'react';
import { get, post, put, del } from '../../lib/api';

interface Doc {
  id: number;
  title: string;
  slug: string;
  is_published: number;
  version: number;
  updated_at: string;
  category_name: string | null;
  category_id: number | null;
}

interface Category {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

const slugify = (name: string) =>
  name.replace(/\.html?$/i, '').toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, '');

export default function AdminDocs({ token }: { token: string }) {
  const [activeTab, setActiveTab] = useState<'docs' | 'categories'>('docs');
  const [docs, setDocs] = useState<Doc[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [showDocForm, setShowDocForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({ title: '', slug: '', content_html: '', is_published: true, category_id: '' });
  const [fileName, setFileName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const [showCatForm, setShowCatForm] = useState(false);
  const [editCatId, setEditCatId] = useState<number | null>(null);
  const [catForm, setCatForm] = useState({ name: '', slug: '' });

  const fetchDocs = () => get('/api/docs').then((data: any) => setDocs(data.documents)).catch(console.error);
  const fetchCategories = () =>
    get('/api/admin/docs/categories', token).then((data: any) => setCategories(data)).catch(console.error);

  useEffect(() => { fetchDocs(); fetchCategories(); }, []);

  // ── 文档 ──────────────────────────────────────────
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!form.title) setForm(f => ({ ...f, title: file.name.replace(/\.html?$/i, '') }));
    if (!editId && !form.slug) setForm(f => ({ ...f, slug: slugify(file.name) }));
    const reader = new FileReader();
    reader.onload = ev => setForm(f => ({ ...f, content_html: ev.target?.result as string || '' }));
    reader.readAsText(file, 'UTF-8');
  };

  const resetDocForm = () => {
    setShowDocForm(false);
    setEditId(null);
    setForm({ title: '', slug: '', content_html: '', is_published: true, category_id: '' });
    setFileName('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.content_html) { alert('请上传 HTML 文件'); return; }
    const payload = { ...form, category_id: form.category_id ? parseInt(form.category_id) : null };
    if (editId) {
      await put(`/api/admin/docs/${editId}`, payload, token);
    } else {
      await post('/api/admin/docs', payload, token);
    }
    resetDocForm();
    fetchDocs();
  };

  const handleEdit = async (doc: Doc) => {
    const detail = await get(`/api/docs/${doc.slug}`);
    setForm({
      title: detail.title,
      slug: detail.slug,
      content_html: detail.content_html,
      is_published: !!detail.is_published,
      category_id: doc.category_id ? String(doc.category_id) : '',
    });
    setFileName('');
    setEditId(doc.id);
    setShowDocForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除此文档？')) return;
    await del(`/api/admin/docs/${id}`, token);
    fetchDocs();
  };

  // ── 分类 ──────────────────────────────────────────
  const resetCatForm = () => {
    setShowCatForm(false);
    setEditCatId(null);
    setCatForm({ name: '', slug: '' });
  };

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxOrder = categories.length > 0 ? Math.max(...categories.map(c => c.sort_order)) + 1 : 0;
    if (editCatId) {
      await put(`/api/admin/docs/categories/${editCatId}`, catForm, token);
    } else {
      await post('/api/admin/docs/categories', { ...catForm, sort_order: maxOrder }, token);
    }
    resetCatForm();
    fetchCategories();
  };

  const handleCatEdit = (cat: Category) => {
    setCatForm({ name: cat.name, slug: cat.slug });
    setEditCatId(cat.id);
    setShowCatForm(true);
  };

  const handleCatDelete = async (id: number) => {
    if (!confirm('删除分类后，该分类下的文档将变为未分类，确认删除？')) return;
    await del(`/api/admin/docs/categories/${id}`, token);
    fetchCategories();
    fetchDocs();
  };

  // ── 上移 / 下移 ──────────────────────────────────
  const moveCategory = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const reordered = [...categories];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    setCategories(reordered);
    await post(
      '/api/admin/docs/categories/reorder',
      { orders: reordered.map((c, i) => ({ id: c.id, sort_order: i })) },
      token
    );
  };

  const docCountForCat = (catId: number) => docs.filter(d => d.category_id === catId).length;

  return (
    <div className="space-y-6">
      {/* Tab bar + action button */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {(['docs', 'categories'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${activeTab === tab ? 'bg-white shadow-sm text-gray-800' : 'text-gray-500 hover:text-gray-700'}`}>
              {tab === 'docs' ? `文档 (${docs.length})` : `分类 (${categories.length})`}
            </button>
          ))}
        </div>
        {activeTab === 'docs' && (
          <button onClick={() => showDocForm ? resetDocForm() : setShowDocForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 transition">
            {showDocForm ? '取消' : '上传文档'}
          </button>
        )}
        {activeTab === 'categories' && (
          <button onClick={() => showCatForm ? resetCatForm() : setShowCatForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 transition">
            {showCatForm ? '取消' : '新建分类'}
          </button>
        )}
      </div>

      {/* ── 文档面板 ── */}
      {activeTab === 'docs' && (
        <>
          {showDocForm && (
            <form onSubmit={handleDocSubmit} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">标题</label>
                  <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Slug（唯一标识）</label>
                  <input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" required disabled={!!editId} />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">所属分类</label>
                  <select value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white">
                    <option value="">无分类</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">HTML 文件</label>
                <label className="flex items-center gap-3 border-2 border-dashed border-gray-300 rounded-xl px-4 py-5 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition">
                  <svg className="w-6 h-6 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <div>
                    {fileName ? (
                      <span className="text-sm text-blue-700 font-medium">{fileName}</span>
                    ) : editId ? (
                      <span className="text-sm text-gray-500">点击替换 HTML 文件（当前已有内容）</span>
                    ) : (
                      <span className="text-sm text-gray-500">点击选择 .html 文件</span>
                    )}
                  </div>
                  <input ref={fileRef} type="file" accept=".html,.htm" className="hidden" onChange={handleFileChange} />
                </label>
                {editId && !fileName && <p className="text-xs text-gray-400 mt-1">不上传新文件则保留原内容</p>}
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  <input type="checkbox" checked={form.is_published} onChange={e => setForm({ ...form, is_published: e.target.checked })} />
                  发布（前端可见）
                </label>
                <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-blue-700 transition">
                  {editId ? '保存' : '上传'}
                </button>
              </div>
            </form>
          )}

          {docs.length === 0 ? (
            <div className="text-center py-16 text-gray-400">暂无文档，点击「上传文档」添加</div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs">
                  <tr>
                    <th className="px-4 py-3 text-left">标题</th>
                    <th className="px-4 py-3 text-left">分类</th>
                    <th className="px-4 py-3 text-left">Slug</th>
                    <th className="px-4 py-3 text-center">版本</th>
                    <th className="px-4 py-3 text-center">状态</th>
                    <th className="px-4 py-3 text-left">更新时间</th>
                    <th className="px-4 py-3 text-center">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {docs.map(doc => (
                    <tr key={doc.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">{doc.title}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{doc.category_name || <span className="text-gray-300">—</span>}</td>
                      <td className="px-4 py-3 text-gray-400 font-mono text-xs">{doc.slug}</td>
                      <td className="px-4 py-3 text-center text-gray-500">v{doc.version}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${doc.is_published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {doc.is_published ? '已发布' : '草稿'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{doc.updated_at?.slice(0, 10)}</td>
                      <td className="px-4 py-3 text-center space-x-2">
                        <button onClick={() => handleEdit(doc)} className="text-xs text-blue-500 hover:text-blue-700">编辑</button>
                        <button onClick={() => handleDelete(doc.id)} className="text-xs text-red-500 hover:text-red-700">删除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ── 分类面板 ── */}
      {activeTab === 'categories' && (
        <>
          {/* 新建 / 编辑表单 */}
          {showCatForm && (
            <form onSubmit={handleCatSubmit} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">分类名称</label>
                  <input
                    value={catForm.name}
                    onChange={e => setCatForm({ name: e.target.value, slug: editCatId ? catForm.slug : slugify(e.target.value) })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    placeholder="例：快速入门"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Slug</label>
                  <input
                    value={catForm.slug}
                    onChange={e => setCatForm({ ...catForm, slug: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                    placeholder="quick-start"
                    required
                  />
                </div>
              </div>
              <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-blue-700 transition">
                {editCatId ? '保存修改' : '创建分类'}
              </button>
            </form>
          )}

          {categories.length === 0 ? (
            <div className="text-center py-16 text-gray-400">暂无分类，点击「新建分类」添加</div>
          ) : (
            <div className="space-y-2">
              {/* 提示 */}
              <p className="text-xs text-gray-400 flex items-center gap-1.5 pb-1">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
                </svg>
                使用 ▲ ▼ 按钮调整分类顺序
              </p>

              {categories.map((cat, index) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3 hover:border-gray-300 hover:shadow-sm transition-all"
                >
                  {/* 上移/下移 */}
                  <div className="flex flex-col gap-0.5 flex-shrink-0">
                    <button
                      onClick={() => moveCategory(index, -1)}
                      disabled={index === 0}
                      className="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600 disabled:opacity-20 disabled:cursor-not-allowed transition text-xs"
                      title="上移"
                    >▲</button>
                    <button
                      onClick={() => moveCategory(index, 1)}
                      disabled={index === categories.length - 1}
                      className="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600 disabled:opacity-20 disabled:cursor-not-allowed transition text-xs"
                      title="下移"
                    >▼</button>
                  </div>

                  {/* 序号 */}
                  <span className="text-xs text-gray-300 w-5 text-center font-mono flex-shrink-0">{index + 1}</span>

                  {/* 名称 + slug */}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-gray-800 truncate">{cat.name}</div>
                    <div className="text-xs text-gray-400 font-mono truncate">{cat.slug}</div>
                  </div>

                  {/* 文档数 */}
                  <span className="text-xs text-gray-400 bg-gray-100 rounded-full px-2.5 py-0.5 flex-shrink-0">
                    {docCountForCat(cat.id)} 篇
                  </span>

                  {/* 操作 */}
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => handleCatEdit(cat)}
                      className="text-xs text-blue-500 hover:text-blue-700 px-2 py-1 rounded hover:bg-blue-50 transition"
                    >
                      编辑
                    </button>
                    <button
                      onClick={() => handleCatDelete(cat.id)}
                      className="text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded hover:bg-red-50 transition"
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
