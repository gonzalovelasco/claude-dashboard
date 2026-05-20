'use client';

import { useState } from 'react';

export function ThinkingBlock({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="my-2 border border-border rounded-md overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-surface-hover transition-colors"
      >
        <span className="text-muted">Thinking</span>
        <span className="text-muted ml-auto">{expanded ? '▼' : '▶'}</span>
      </button>
      {expanded && (
        <div className="px-3 py-2 bg-background text-xs text-muted border-t border-border whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
          {content}
        </div>
      )}
    </div>
  );
}
