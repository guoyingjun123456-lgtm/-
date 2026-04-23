import { useState, useEffect } from 'react';
import { get, post, put, del } from '../../lib/api';

interface Invoice {
  id: number;
  invoice_no: string;
  date: string;
  customer_name: string;
  customer_tax_id: string;
  contact_email: string;
  contact_phone: string;
  description: string;
  amount_subtotal: number;
  tax_amount: number;
  amount_total: number;
  status: string;
  payment_proof_url: string | null;
  invoice_file_url: string | null;
  created_at: string;
}

interface MonthReport {
  month: string;
  total: number;
  total_amount: number;
  paid_amount: number;
  issued_amount: number;
  draft_count: number;
  issued_count: number;
  paid_count: number;
  void_count: number;
}

const statusOptions = ['draft', 'issued', 'paid', 'void'];
const statusLabels: Record<string, string> = { draft: '申请中', issued: '已开具', paid: '已支付', void: '已作废' };
const statusColors: Record<string, string> = {
  draft: 'bg-amber-100 text-amber-700',
  issued: 'bg-blue-100 text-blue-600',
  paid: 'bg-emerald-100 text-emerald-700',
  void: 'bg-red-100 text-red-500',
};

export default function AdminInvoices({ token }: { token: string }) {
  const [activeTab, setActiveTab] = useState<'list' | 'report'>('list');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [report, setReport] = useState<MonthReport[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    invoice_no: '', date: new Date().toISOString().split('T')[0],
    customer_name: '', customer_tax_id: '', description: '', tax_rate: 0.06,
    items: [{ description: '', quantity: 1, unit_price: 0 }],
  });

  const authHeaders = { 'Authorization': `Bearer ${token}` };

  const fetchInvoices = () => {
    get('/api/invoices').then(data => setInvoices(data.invoices)).catch(console.error);
  };

  const fetchReport = () => {
    fetch('/api/admin/invoices/report', { headers: authHeaders })
      .then(r => r.json()).then(setReport).catch(console.error);
  };

  useEffect(() => { fetchInvoices(); }, []);
  useEffect(() => { if (activeTab === 'report') fetchReport(); }, [activeTab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await post('/api/admin/invoices', form, token);
      setShowForm(false);
      setForm({ invoice_no: '', date: new Date().toISOString().split('T')[0], customer_name: '', customer_tax_id: '', description: '', tax_rate: 0.06, items: [{ description: '', quantity: 1, unit_price: 0 }] });
      fetchInvoices();
    } catch (e: any) { setError(e.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除？')) return;
    try { await del(`/api/admin/invoices/${id}`, token); fetchInvoices(); }
    catch (e: any) { setError(e.message); }
  };

  const handleStatusChange = async (id: number, status: string) => {
    try { await put(`/api/admin/invoices/${id}`, { status }, token); fetchInvoices(); }
    catch (e: any) { setError(e.message); }
  };

  const handleUploadInvoice = async (id: number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`/api/admin/invoices/${id}/upload-invoice`, { method: 'POST', headers: authHeaders, body: fd });
    if (res.ok) fetchInvoices();
  };

  const handleBatchExportPDF = async () => {
    if (selected.length === 0) { alert('请先选择发票'); return; }
    const res = await fetch('/api/admin/invoices/batch/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ invoice_ids: selected }),
    });
    if (res.ok) {
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `invoices_${Date.now()}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };

  const handleExportCsv = async (status?: string) => {
    const url = `/api/admin/invoices/export-requests${status ? `?status=${status}` : ''}`;
    const res = await fetch(url, { headers: authHeaders });
    if (res.ok) {
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `invoices_${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };

  const addItem = () => setForm({ ...form, items: [...form.items, { description: '', quantity: 1, unit_price: 0 }] });
  const removeItem = (i: number) => setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) });
  const updateItem = (i: number, field: string, value: any) => {
    const items = [...form.items];
    (items[i] as any)[field] = value;
    setForm({ ...form, items });
  };

  const toggleSelect = (id: number) => setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const filtered = filterStatus ? invoices.filter(i => i.status === filterStatus) : invoices;

  const reportTotal = report.reduce((acc, r) => ({
    total: acc.total + r.total,
    total_amount: acc.total_amount + r.total_amount,
    paid_amount: acc.paid_amount + r.paid_amount,
    issued_amount: acc.issued_amount + r.issued_amount,
  }), { total: 0, total_amount: 0, paid_amount: 0, issued_amount: 0 });

  return (
    <div className="space-y-5">
      {/* 标题 + 标签 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">发票管理</h2>
          <div className="flex bg-gray-100 rounded-lg p-0.5 text-xs">
            {(['list', 'report'] as const).map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-md font-medium transition ${activeTab === tab ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                {tab === 'list' ? '发票列表' : '财务报表'}
              </button>
            ))}
          </div>
        </div>
        {activeTab === 'list' && (
          <div className="flex gap-2">
            <button onClick={() => handleExportCsv('draft')} className="border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg text-xs hover:bg-gray-50 transition">
              导出申请 CSV
            </button>
            <button onClick={() => handleExportCsv()} className="border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg text-xs hover:bg-gray-50 transition">
              导出全部 CSV
            </button>
            {selected.length > 0 && (
              <button onClick={handleBatchExportPDF} className="bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-emerald-700 transition">
                批量 PDF ({selected.length})
              </button>
            )}
            <button onClick={() => setShowForm(!showForm)} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-blue-700 transition">
              {showForm ? '取消' : '创建发票'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg px-4 py-2 flex justify-between">
          {error}<button onClick={() => setError('')}>&times;</button>
        </div>
      )}

      {/* ===== 发票列表 ===== */}
      {activeTab === 'list' && (
        <>
          {showForm && (
            <form onSubmit={handleCreate} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: '发票号', key: 'invoice_no', required: true },
                  { label: '日期', key: 'date', type: 'date', required: true },
                  { label: '税率', key: 'tax_rate', type: 'number', step: '0.01' },
                  { label: '客户名称', key: 'customer_name' },
                  { label: '客户税号', key: 'customer_tax_id' },
                  { label: '描述', key: 'description' },
                ].map(({ label, key, type = 'text', required, step }) => (
                  <div key={key}>
                    <label className="block text-xs text-gray-500 mb-1">{label}</label>
                    <input type={type} step={step} required={required}
                      value={(form as any)[key]}
                      onChange={e => setForm({ ...form, [key]: type === 'number' ? parseFloat(e.target.value) || 0 : e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                  </div>
                ))}
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-gray-500 font-medium">明细项</label>
                  <button type="button" onClick={addItem} className="text-xs text-blue-500 hover:text-blue-700">+ 添加行</button>
                </div>
                {form.items.map((item, i) => (
                  <div key={i} className="flex gap-2 mb-2">
                    <input value={item.description} onChange={e => updateItem(i, 'description', e.target.value)}
                      placeholder="描述" className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                    <input type="number" value={item.quantity} onChange={e => updateItem(i, 'quantity', parseFloat(e.target.value) || 0)}
                      placeholder="数量" className="w-20 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                    <input type="number" step="0.01" value={item.unit_price} onChange={e => updateItem(i, 'unit_price', parseFloat(e.target.value) || 0)}
                      placeholder="单价" className="w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                    <span className="w-24 flex items-center text-sm text-gray-500">¥{(item.quantity * item.unit_price).toFixed(2)}</span>
                    {form.items.length > 1 && (
                      <button type="button" onClick={() => removeItem(i)} className="text-red-400 hover:text-red-600">&times;</button>
                    )}
                  </div>
                ))}
              </div>
              <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-blue-700 transition">创建</button>
            </form>
          )}

          {/* 筛选 */}
          <div className="flex gap-2">
            {['', 'draft', 'issued', 'paid', 'void'].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${filterStatus === s ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {s ? statusLabels[s] : '全部'}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 text-gray-400">暂无发票</div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs">
                  <tr>
                    <th className="px-4 py-3 text-left w-8">
                      <input type="checkbox" onChange={e => setSelected(e.target.checked ? filtered.map(i => i.id) : [])}
                        checked={selected.length === filtered.length && filtered.length > 0} />
                    </th>
                    <th className="px-4 py-3 text-left">发票号</th>
                    <th className="px-4 py-3 text-left">日期</th>
                    <th className="px-4 py-3 text-left">客户</th>
                    <th className="px-4 py-3 text-right">金额</th>
                    <th className="px-4 py-3 text-center">状态</th>
                    <th className="px-4 py-3 text-center">发票文件</th>
                    <th className="px-4 py-3 text-center">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(inv => (
                    <>
                      <tr key={inv.id} className="hover:bg-gray-50 border-t border-gray-100">
                        <td className="px-4 py-3">
                          <input type="checkbox" checked={selected.includes(inv.id)} onChange={() => toggleSelect(inv.id)} />
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-medium">{inv.invoice_no}</td>
                        <td className="px-4 py-3 text-gray-500 text-xs">{inv.date}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-xs">{inv.customer_name || '-'}</div>
                          {inv.contact_email && <div className="text-[10px] text-gray-400">{inv.contact_email}</div>}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-xs">¥{inv.amount_total.toFixed(2)}</td>
                        <td className="px-4 py-3 text-center">
                          <select value={inv.status} onChange={e => handleStatusChange(inv.id, e.target.value)}
                            className={`text-xs border-0 rounded-full px-2 py-0.5 font-medium ${statusColors[inv.status]}`}>
                            {statusOptions.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {inv.invoice_file_url ? (
                            <a href={inv.invoice_file_url} target="_blank" rel="noreferrer"
                              className="text-xs text-emerald-600 hover:text-emerald-800 font-medium">下载</a>
                          ) : (
                            <label className="cursor-pointer text-xs text-indigo-500 hover:text-indigo-700">
                              上传发票
                              <input type="file" accept="image/*,application/pdf,.zip,.rar,.7z" className="hidden"
                                onChange={e => e.target.files?.[0] && handleUploadInvoice(inv.id, e.target.files[0])} />
                            </label>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button onClick={() => setExpandedId(expandedId === inv.id ? null : inv.id)}
                            className="text-xs text-gray-500 hover:text-gray-700 mr-2">
                            {expandedId === inv.id ? '收起' : '详情'}
                          </button>
                          <a href={`/api/invoices/${inv.id}/download`} download className="text-xs text-emerald-500 hover:text-emerald-700 mr-2">PDF</a>
                          <button onClick={() => handleDelete(inv.id)} className="text-xs text-red-500 hover:text-red-700">删除</button>
                        </td>
                      </tr>
                      {expandedId === inv.id && (
                        <tr key={`${inv.id}-detail`} className="bg-indigo-50/50">
                          <td colSpan={8} className="px-6 py-3">
                            <div className="grid grid-cols-3 gap-x-8 gap-y-1 text-xs text-gray-600">
                              {inv.customer_tax_id && <span><span className="text-gray-400">税号：</span>{inv.customer_tax_id}</span>}
                              {inv.contact_email && <span><span className="text-gray-400">邮箱：</span>{inv.contact_email}</span>}
                              {inv.contact_phone && <span><span className="text-gray-400">电话：</span>{inv.contact_phone}</span>}
                              {inv.description && <span className="col-span-2"><span className="text-gray-400">说明：</span>{inv.description}</span>}
                              <span><span className="text-gray-400">小计：</span>¥{inv.amount_subtotal?.toFixed(2) ?? '0.00'} · 税额 ¥{inv.tax_amount?.toFixed(2) ?? '0.00'}</span>
                              <span><span className="text-gray-400">提交时间：</span>{inv.created_at?.slice(0, 16)}</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ===== 财务报表 ===== */}
      {activeTab === 'report' && (
        <div className="space-y-4">
          {/* 汇总 */}
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: '累计发票', value: reportTotal.total, unit: '张', color: 'text-gray-800' },
              { label: '累计金额', value: `¥${reportTotal.total_amount.toFixed(0)}`, color: 'text-gray-800' },
              { label: '已收款', value: `¥${reportTotal.paid_amount.toFixed(0)}`, color: 'text-emerald-600' },
              { label: '待收款', value: `¥${reportTotal.issued_amount.toFixed(0)}`, color: 'text-orange-500' },
            ].map((s, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-200 px-4 py-3 text-center">
                <div className={`text-xl font-bold ${s.color}`}>{s.value}{s.unit}</div>
                <div className="text-[10px] text-gray-400 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* 月度明细 */}
          {report.length === 0 ? (
            <div className="text-center py-16 text-gray-400">暂无数据</div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-4 py-3 text-left">月份</th>
                    <th className="px-4 py-3 text-right">发票数</th>
                    <th className="px-4 py-3 text-right">合计金额</th>
                    <th className="px-4 py-3 text-right">已收款</th>
                    <th className="px-4 py-3 text-right">已开待收</th>
                    <th className="px-4 py-3 text-right">申请中</th>
                    <th className="px-4 py-3 text-right">已开具</th>
                    <th className="px-4 py-3 text-right">已支付</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {report.map(r => (
                    <tr key={r.month} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium">{r.month}</td>
                      <td className="px-4 py-3 text-right text-gray-600">{r.total}</td>
                      <td className="px-4 py-3 text-right font-semibold">¥{r.total_amount.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-medium">¥{r.paid_amount.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-orange-500">¥{r.issued_amount.toFixed(2)}</td>
                      <td className="px-4 py-3 text-right text-gray-400">{r.draft_count}</td>
                      <td className="px-4 py-3 text-right text-blue-500">{r.issued_count}</td>
                      <td className="px-4 py-3 text-right text-emerald-500">{r.paid_count}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                  <tr>
                    <td className="px-4 py-3 font-bold text-gray-700">合计</td>
                    <td className="px-4 py-3 text-right font-bold">{reportTotal.total}</td>
                    <td className="px-4 py-3 text-right font-bold">¥{reportTotal.total_amount.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">¥{reportTotal.paid_amount.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-bold text-orange-500">¥{reportTotal.issued_amount.toFixed(2)}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <button onClick={() => handleExportCsv('draft')} className="border border-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 transition">
              导出申请记录 CSV
            </button>
            <button onClick={() => handleExportCsv()} className="border border-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 transition">
              导出全部记录 CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
