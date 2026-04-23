import { useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Monitor from './pages/Monitor';
import Invoices from './pages/Invoices';
import Docs from './pages/Docs';
import Admin from './pages/admin/Admin';
import './index.css';

function App() {
  const [connected, setConnected] = useState(false);

  const handleConnectionChange = useCallback((c: boolean) => {
    setConnected(c);
  }, []);

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50">
        <Routes>
          <Route path="/admin/*" element={<Admin />} />
          <Route path="*" element={
            <>
              <Header connected={connected} />
              <main>
                <Routes>
                  <Route path="/" element={<Monitor onConnectionChange={handleConnectionChange} />} />
                  <Route path="/invoices" element={<Invoices />} />
                  <Route path="/docs" element={<Docs />} />
                </Routes>
              </main>
            </>
          } />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
