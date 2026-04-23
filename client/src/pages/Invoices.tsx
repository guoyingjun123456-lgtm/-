import { useEffect, useState } from 'react';
import { get, post } from '../lib/api';

interface Invoice {
  id: number;
  invoice_no: string;
  date: string;
  customer_name: string;
  amount_total: number;
  tax_amount: number;
  tax_rate: number;
  status: string;
  payment_proof_url: string | null;
  invoice_file_url: string | null;
  description: string;
}

interface Company {
  name: string;
  tax_id: string;
  address: string;
  bank_name: string;
  bank_account: string;
  contact_phone: string;
  contact_email: string;
}

interface InvoiceDetail extends Invoice {
  customer_tax_id: string;
  contact_email: string;
  contact_phone: string;
  items: { description: string; quantity: number; unit_price: number; amount: number }[];
  attachments: { file_url: string; original_name: string }[];
  company: Company;
  amount_subtotal: number;
  invoice_file_url: string | null;
}

const statusMap: Record<string, { label: string; color: string }> = {
  draft:  { label: '申请中', color: 'bg-amber-100 text-amber-700' },
  issued: { label: '已开具', color: 'bg-blue-100 text-blue-600' },
  paid:   { label: '已支付', color: 'bg-emerald-100 text-emerald-700' },
  void:   { label: '已作废', color: 'bg-red-100 text-red-500' },
};

const emptyForm = { customer_name: '', customer_tax_id: '', contact_email: '', contact_phone: '', description: '', amount: '' };

function RequestModal({ company, onClose, onSuccess }: {
  company: Company | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [screenshotUploading, setScreenshotUploading] = useState(false);
  const [screenshotDone, setScreenshotDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await post('/api/invoices/request', form);
      setSubmittedId(data.id);
      setDone(true);
      onSuccess();
    } catch (err: any) {
      setError(err.message || '提交失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const handleScreenshot = async (file: File) => {
    if (!submittedId) return;
    setScreenshotUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await fetch(`/api/invoices/request/${submittedId}/screenshot`, { method: 'POST', body: formData });
      setScreenshotDone(true);
      onSuccess();
    } finally {
      setScreenshotUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
        {done ? (
          <div className="p-10 text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">申请已提交</h3>
            <p className="text-sm text-gray-500 mb-5">我们将尽快审核并开具发票，请留意联系方式</p>

            {!screenshotDone ? (
              <div className="border border-dashed border-gray-200 rounded-xl p-4 mb-5">
                <p className="text-xs text-gray-400 mb-3">如已付款，可上传截图方便核对（可选）</p>
                <label className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition ${screenshotUploading ? 'bg-gray-100 text-gray-400' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'}`}>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  {screenshotUploading ? '上传中…' : '上传付款截图'}
                  <input type="file" accept="image/*" className="hidden" disabled={screenshotUploading}
                    onChange={e => e.target.files?.[0] && handleScreenshot(e.target.files[0])} />
                </label>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 text-emerald-600 text-sm mb-5">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                截图已上传
              </div>
            )}

            <button onClick={onClose} className="bg-indigo-600 text-white px-6 py-2 rounded-xl text-sm font-medium hover:bg-indigo-700 transition">
              关闭
            </button>
          </div>
        ) : (
          <>
            <div className="px-6 pt-6 pb-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">申请开票</h3>
              <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
            </div>

            {company?.name && (
              <div className="px-6 pt-4 pb-0">
                <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-4 py-3 text-xs text-indigo-700">
                  <span className="font-semibold">开票方：</span>{company.name}
                  {company.tax_id && <span className="ml-3 text-indigo-500">税号 {company.tax_id}</span>}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="px-6 py-4 space-y-3">
              {error && (
                <div className="bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl px-4 py-2">{error}</div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-500 mb-1">发票抬头 <span className="text-red-400">*</span></label>
                  <input
                    value={form.customer_name} onChange={e => setForm({ ...form, customer_name: e.target.value })}
                    required placeholder="公司全称或个人姓名"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-500 mb-1">纳税人识别号</label>
                  <input
                    value={form.customer_tax_id} onChange={e => setForm({ ...form, customer_tax_id: e.target.value })}
                    placeholder="企业税号（个人可不填）"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">联系邮箱</label>
                  <input
                    type="email" value={form.contact_email} onChange={e => setForm({ ...form, contact_email: e.target.value })}
                    placeholder="用于接收发票"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">联系电话</label>
                  <input
                    value={form.contact_phone} onChange={e => setForm({ ...form, contact_phone: e.target.value })}
                    placeholder="手机或座机"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">申请金额（元）</label>
                  <input
                    type="number" min="0" step="0.01" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}
                    placeholder="0.00（可不填）"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">服务说明</label>
                  <input
                    value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                    placeholder="如：API 服务费"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-400 transition"
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-2 justify-end">
                <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-sm text-gray-500 hover:bg-gray-50 transition border border-gray-200">
                  取消
                </button>
                <button type="submit" disabled={loading}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition disabled:opacity-60"
                >
                  {loading ? '提交中…' : '提交申请'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function Invoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [company, setCompany] = useState<Company | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showRequest, setShowRequest] = useState(false);

  const fetchData = () => {
    get('/api/invoices/company').then(setCompany).catch(console.error);
    get('/api/invoices').then(data => {
      setInvoices(data.invoices);
      setStats(data.stats);
    }).catch(console.error);
  };

  useEffect(() => { fetchData(); }, []);

  const openDetail = (id: number) => {
    get(`/api/invoices/${id}`).then(setDetail).catch(console.error);
  };

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <div className="max-w-4xl mx-auto px-5 py-6 space-y-5">

        {/* 顶栏：公司信息 + 申请按钮 */}
        <div className="flex items-start justify-between gap-4">
          {company?.name ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-4 flex-1">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center">
                  <svg className="w-3.5 h-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>
                <span className="text-sm font-bold text-gray-900">{company.name}</span>
                {company.tax_id && <span className="text-xs text-gray-400 bg-gray-50 rounded-full px-2 py-0.5">税号 {company.tax_id}</span>}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500">
                {company.address && <span>{company.address}</span>}
                {company.bank_name && <span>{company.bank_name} {company.bank_account}</span>}
                {company.contact_email && <span>{company.contact_email}</span>}
                {company.contact_phone && <span>{company.contact_phone}</span>}
              </div>
            </div>
          ) : <div className="flex-1" />}

          <button
            onClick={() => setShowRequest(true)}
            className="flex-shrink-0 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm shadow-indigo-200"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            申请开票
          </button>
        </div>

        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {[
              { label: '全部',   value: stats.total,        color: 'text-gray-800' },
              { label: '申请中', value: stats.draft_count,  color: 'text-amber-600' },
              { label: '已开具', value: stats.issued_count, color: 'text-blue-600' },
              { label: '已支付', value: stats.paid_count,   color: 'text-emerald-600' },
              { label: '已收款', value: `¥${(stats.paid_total || 0).toFixed(0)}`,   color: 'text-emerald-600' },
              { label: '待收款', value: `¥${(stats.issued_total || 0).toFixed(0)}`, color: 'text-orange-500' },
            ].map((s, i) => (
              <div key={i} className="bg-white rounded-xl border border-gray-100 shadow-sm px-3 py-3 text-center">
                <div className={`text-lg font-bold ${s.color}`}>{s.value}</div>
                <div className="text-[10px] text-gray-400 mt-0.5 tracking-wide">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* 发票列表 */}
        {invoices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-28 text-center fade-in">
            <div className="w-20 h-20 mb-5 rounded-3xl bg-gradient-to-br from-indigo-50 to-blue-100 flex items-center justify-center">
              <svg className="w-10 h-10 text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <p className="text-base font-semibold text-gray-500">暂无发票记录</p>
            <p className="text-sm text-gray-400 mt-1.5">点击右上角「申请开票」提交申请</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden fade-in">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-[11px] text-gray-400 uppercase tracking-wide">
                <tr>
                  <th className="px-5 py-3 text-left">发票号</th>
                  <th className="px-4 py-3 text-left">日期</th>
                  <th className="px-4 py-3 text-left">抬头</th>
                  <th className="px-4 py-3 text-right">金额</th>
                  <th className="px-4 py-3 text-center">状态</th>
                  <th className="px-4 py-3 text-center">凭证</th>
                  <th className="px-4 py-3 text-center">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {invoices.map(inv => {
                  const s = statusMap[inv.status] || statusMap.draft;
                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-5 py-3 font-medium text-gray-900 font-mono text-xs">{inv.invoice_no}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{inv.date}</td>
                      <td className="px-4 py-3 text-gray-700">{inv.customer_name || '-'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-900">
                        {inv.amount_total > 0 ? `¥${inv.amount_total.toFixed(2)}` : '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${s.color}`}>{s.label}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {inv.payment_proof_url ? (
                          <img
                            src={inv.payment_proof_url}
                            className="w-9 h-9 object-cover rounded-lg cursor-pointer mx-auto hover:opacity-80 transition"
                            onClick={() => setImagePreview(inv.payment_proof_url)}
                            alt="凭证"
                          />
                        ) : (
                          <span className="text-gray-200">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button onClick={() => openDetail(inv.id)} className="text-indigo-500 hover:text-indigo-700 text-xs font-medium mr-3 transition">
                          详情
                        </button>
                        {inv.invoice_file_url && (
                          <a href={inv.invoice_file_url} download className="text-emerald-500 hover:text-emerald-700 text-xs font-medium transition">
                            下载发票
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 申请弹窗 */}
      {showRequest && (
        <RequestModal
          company={company}
          onClose={() => setShowRequest(false)}
          onSuccess={() => { fetchData(); setTimeout(() => setShowRequest(false), 2500); }}
        />
      )}

      {/* 发票详情弹窗 */}
      {detail && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setDetail(null)}>
          <div className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] overflow-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="px-6 pt-5 pb-4 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white rounded-t-2xl">
              <div>
                <h3 className="font-bold text-gray-900">发票详情</h3>
                <p className="text-xs text-gray-400 font-mono mt-0.5">{detail.invoice_no}</p>
              </div>
              <button onClick={() => setDetail(null)} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
            </div>

            <div className="px-6 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {[
                  ['日期', detail.date],
                  ['状态', statusMap[detail.status]?.label],
                  ['抬头', detail.customer_name || '-'],
                  ['税号', detail.customer_tax_id || '-'],
                  ['邮箱', detail.contact_email || '-'],
                  ['电话', detail.contact_phone || '-'],
                ].map(([label, val]) => (
                  <div key={label}>
                    <span className="text-gray-400 text-xs">{label}</span>
                    <div className="text-gray-800 mt-0.5">{val}</div>
                  </div>
                ))}
              </div>

              {detail.description && (
                <div className="bg-gray-50 rounded-xl px-4 py-3 text-sm text-gray-600">{detail.description}</div>
              )}

              {detail.items && detail.items.length > 0 && (
                <table className="w-full text-sm">
                  <thead className="text-[11px] text-gray-400 uppercase tracking-wide border-b border-gray-100">
                    <tr>
                      <th className="py-2 text-left">描述</th>
                      <th className="py-2 text-right">数量</th>
                      <th className="py-2 text-right">单价</th>
                      <th className="py-2 text-right">金额</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {detail.items.map((item, i) => (
                      <tr key={i}>
                        <td className="py-2">{item.description}</td>
                        <td className="py-2 text-right text-gray-500">{item.quantity}</td>
                        <td className="py-2 text-right text-gray-500">¥{item.unit_price.toFixed(2)}</td>
                        <td className="py-2 text-right font-medium">¥{item.amount.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {detail.amount_total > 0 && (
                <div className="border-t border-gray-100 pt-3 space-y-1 text-sm text-right">
                  <div className="text-gray-500">小计 ¥{detail.amount_subtotal.toFixed(2)}</div>
                  <div className="text-gray-500">税额 ({(detail.tax_rate * 100).toFixed(0)}%) ¥{detail.tax_amount.toFixed(2)}</div>
                  <div className="text-lg font-bold text-gray-900">合计 ¥{detail.amount_total.toFixed(2)}</div>
                </div>
              )}

              {detail.invoice_file_url && (
                <div className="border-t border-gray-100 pt-3">
                  <a href={detail.invoice_file_url} download
                    className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-sm font-medium hover:bg-emerald-100 transition">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    下载发票
                  </a>
                </div>
              )}

              {detail.payment_proof_url && (
                <div>
                  <div className="text-xs text-gray-400 mb-2">支付凭证</div>
                  <img src={detail.payment_proof_url} className="max-w-full rounded-xl" alt="凭证" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 图片预览 */}
      {imagePreview && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50" onClick={() => setImagePreview(null)}>
          <img src={imagePreview} className="max-w-[90vw] max-h-[90vh] rounded-xl" alt="预览" />
        </div>
      )}
    </div>
  );
}
