'use client';

import { useRef, useEffect } from 'react';
import { useSSE } from '@/hooks/useSSE';

interface LiveSessionPanelProps {
  sessionId: string;
  onClose: () => void;
}

export function LiveSessionPanel({ sessionId, onClose }: LiveSessionPanelProps) {
  const { messages, status } = useSSE(`/api/live/${sessionId}`);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleStop = async () => {
    await fetch(`/api/live/${sessionId}`, { method: 'DELETE' });
  };

  const statusColor = {
    idle: 'text-muted',
    connecting: 'text-warning',
    connected: 'text-success',
    done: 'text-muted',
    error: 'text-error',
  }[status];

  // Parse stream-json output to extract readable text
  const displayText = messages
    .map((msg) => {
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.event?.delta?.text) return parsed.event.delta.text;
        if (parsed?.subtype === 'api_retry') return `\n[Retrying: ${parsed.error}]\n`;
        return '';
      } catch {
        return msg;
      }
    })
    .join('');

  return (
    <div className="flex flex-col h-full border border-border rounded-lg overflow-hidden bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface shrink-0">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${status === 'connected' ? 'bg-success animate-pulse' : status === 'done' ? 'bg-muted' : 'bg-warning'}`} />
          <span className="text-xs font-mono text-muted">{sessionId.slice(0, 8)}</span>
          <span className={`text-[10px] ${statusColor}`}>{status}</span>
        </div>
        <div className="flex items-center gap-1">
          {status === 'connected' && (
            <button
              onClick={handleStop}
              className="text-xs px-2 py-1 bg-error/20 text-error rounded hover:bg-error/30 transition-colors"
            >
              Stop
            </button>
          )}
          <button
            onClick={onClose}
            className="text-xs px-2 py-1 text-muted hover:text-foreground transition-colors"
          >
            Close
          </button>
        </div>
      </div>

      {/* Output */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground">
        {displayText || (
          <span className="text-muted italic">
            {status === 'connecting' ? 'Connecting...' : 'Waiting for output...'}
          </span>
        )}
      </div>
    </div>
  );
}
