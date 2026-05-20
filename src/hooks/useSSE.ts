'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

type SSEStatus = 'idle' | 'connecting' | 'connected' | 'done' | 'error';

export function useSSE(url: string | null) {
  const [messages, setMessages] = useState<string[]>([]);
  const [status, setStatus] = useState<SSEStatus>('idle');
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!url) {
      setStatus('idle');
      return;
    }

    setStatus('connecting');
    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.onopen = () => setStatus('connected');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as string;
        setMessages((prev) => [...prev, data]);
      } catch {
        setMessages((prev) => [...prev, event.data]);
      }
    };

    es.onerror = () => {
      setStatus('done');
      es.close();
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [url]);

  const clear = useCallback(() => setMessages([]), []);

  return { messages, status, clear };
}
