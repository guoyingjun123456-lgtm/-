import { useEffect, useRef, useCallback, useState } from 'react';

type SSEHandler = (event: string, data: any) => void;

export function useSSE(url: string, onMessage: SSEHandler) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    const es = new EventSource(url);

    es.addEventListener('connected', () => setConnected(true));

    es.addEventListener('llm.check', (e) => {
      try {
        handlerRef.current('llm.check', JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener('invoice.update', (e) => {
      try {
        handlerRef.current('invoice.update', JSON.parse(e.data));
      } catch {}
    });

    es.addEventListener('doc.update', (e) => {
      try {
        handlerRef.current('doc.update', JSON.parse(e.data));
      } catch {}
    });

    es.onerror = () => setConnected(false);

    return () => es.close();
  }, [url]);

  return connected;
}
