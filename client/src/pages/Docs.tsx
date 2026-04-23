import { useEffect, useState } from 'react';
import { get } from '../lib/api';

interface Doc {
  id: number;
  title: string;
  slug: string;
  category_name: string | null;
  version: number;
  updated_at: string;
}

interface DocDetail {
  id: number;
  title: string;
  slug: string;
  content_html: string;
  version: number;
  updated_at: string;
  category_name: string | null;
}

export default function Docs() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [current, setCurrent] = useState<DocDetail | null>(null);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  useEffect(() => {
    get('/api/docs').then((data: any) => {
      setDocs(data.documents);
      if (data.documents.length > 0) loadDoc(data.documents[0].slug);
    }).catch(console.error);
  }, []);

  const loadDoc = (slug: string) => {
    get(`/api/docs/${slug}`).then(setCurrent).catch(console.error);
  };

  const toggleCat = (cat: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  };

  const filtered = docs.filter(d =>
    !search || d.title.toLowerCase().includes(search.toLowerCase())
  );

  const grouped = filtered.reduce((acc: Record<string, Doc[]>, d) => {
    const cat = d.category_name || '未分类';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(d);
    return acc;
  }, {});

  return (
    <div className="flex h-[calc(100vh-57px)] bg-gray-50">
      {/* Sidebar — z-[9999] ensures it's always above the iframe compositing layer */}
      <div className="w-60 bg-white border-r border-gray-200 flex flex-col flex-shrink-0 relative z-[9999]">
        <div className="p-3 border-b border-gray-100">
          <div className="relative">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索文档..."
              className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-400 focus:bg-white transition"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto py-2">
          {docs.length === 0 ? (
            <p className="px-4 py-3 text-xs text-gray-400">暂无文档</p>
          ) : Object.keys(grouped).length === 0 ? (
            <p className="px-4 py-3 text-xs text-gray-400">无匹配结果</p>
          ) : (
            Object.entries(grouped).map(([cat, catDocs]) => {
              const isCollapsed = collapsed.has(cat);
              return (
                <div key={cat} className="mb-1">
                  <button
                    onClick={() => toggleCat(cat)}
                    className="w-full px-4 py-1.5 flex items-center gap-1.5 hover:bg-gray-50 transition-colors"
                  >
                    <svg
                      className={`w-3 h-3 text-gray-400 transition-transform flex-shrink-0 ${isCollapsed ? '-rotate-90' : ''}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                    </svg>
                    <span className="text-sm font-semibold text-gray-900">{cat}</span>
                    <span className="text-[10px] text-gray-400 bg-gray-100 rounded px-1 ml-auto">{catDocs.length}</span>
                  </button>
                  {!isCollapsed && catDocs.map(doc => (
                    <button
                      key={doc.slug}
                      onClick={() => loadDoc(doc.slug)}
                      className={`w-full text-left px-4 py-2 text-sm transition-all border-l-2 ${
                        current?.slug === doc.slug
                          ? 'bg-blue-50 text-blue-700 font-medium border-blue-500'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-800 border-transparent'
                      }`}
                    >
                      {doc.title}
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Content — pointer-events-none on wrapper prevents iframe from intercepting sidebar clicks */}
      <div className="flex-1 flex flex-col overflow-hidden pointer-events-none">
        {current ? (
          <>
            <div className="bg-white border-b border-gray-200 px-7 py-3 flex-shrink-0 flex items-center gap-2 min-h-[49px]">
              {current.category_name && (
                <>
                  <span className="text-xs text-gray-400">{current.category_name}</span>
                  <svg className="w-3 h-3 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </>
              )}
              <span className="text-sm font-semibold text-gray-800">{current.title}</span>
              <span className="ml-auto text-xs text-gray-400">
                v{current.version} · {current.updated_at?.slice(0, 10)}
              </span>
            </div>
            <iframe
              key={current.slug}
              srcDoc={current.content_html}
              title={current.title}
              sandbox="allow-scripts allow-forms allow-modals"
              className="flex-1 w-full border-0 bg-white pointer-events-auto"
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <svg className="w-7 h-7 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <p className="text-sm">从左侧选择一篇文档</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
