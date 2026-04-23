import { useState, useEffect } from 'react';
import { get, put } from '../../lib/api';

export default function AdminCompany({ token }: { token: string }) {
  const [form, setForm] = useState({
    name: '', tax_id: '', address: '', bank_name: '', bank_account: '', contact_phone: '', contact_email: '',
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    get('/api/invoices/company').then(data => {
      if (data) setForm({
        name: data.name || '',
        tax_id: data.tax_id || '',
        address: data.address || '',
        bank_name: data.bank_name || '',
        bank_account: data.bank_account || '',
        contact_phone: data.contact_phone || '',
        contact_email: data.contact_email || '',
      });
    }).catch(console.error);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await put('/api/admin/company', form, token);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const fields = [
    { key: 'name', label: '公司名称', placeholder: '我的公司有限公司' },
    { key: 'tax_id', label: '税号', placeholder: '91110105MA00XXXXXX' },
    { key: 'address', label: '地址', placeholder: '北京市朝阳区...' },
    { key: 'bank_name', label: '开户银行', placeholder: '中国银行' },
    { key: 'bank_account', label: '银行账号', placeholder: '6217...' },
    { key: 'contact_phone', label: '联系电话', placeholder: '010-12345678' },
    { key: 'contact_email', label: '联系邮箱', placeholder: 'info@example.com' },
  ];

  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold mb-4">公司信息</h2>
      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        {fields.map(f => (
          <div key={f.key}>
            <label className="block text-xs text-gray-500 mb-1">{f.label}</label>
            <input
              value={(form as any)[f.key]}
              onChange={e => setForm({ ...form, [f.key]: e.target.value })}
              placeholder={f.placeholder}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        ))}
        <div className="flex items-center gap-3">
          <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg text-sm hover:bg-blue-700 transition">
            保存
          </button>
          {saved && <span className="text-green-600 text-sm">已保存</span>}
        </div>
      </form>
    </div>
  );
}
