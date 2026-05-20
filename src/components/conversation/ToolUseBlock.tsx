'use client';

import { useState } from 'react';

const TOOL_COLORS: Record<string, string> = {
  Bash: 'bg-green-900/30 text-green-400 border-green-800',
  Edit: 'bg-yellow-900/30 text-yellow-400 border-yellow-800',
  Read: 'bg-blue-900/30 text-blue-400 border-blue-800',
  Write: 'bg-purple-900/30 text-purple-400 border-purple-800',
  Grep: 'bg-orange-900/30 text-orange-400 border-orange-800',
  Glob: 'bg-orange-900/30 text-orange-400 border-orange-800',
  Agent: 'bg-cyan-900/30 text-cyan-400 border-cyan-800',
};

const DEFAULT_COLOR = 'bg-surface text-muted border-border';

interface ToolUseBlockProps {
  name: string;
  input: Record<string, unknown>;
}

export function ToolUseBlock({ name, input }: ToolUseBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const colorClass = TOOL_COLORS[name] || DEFAULT_COLOR;
  const inputStr = JSON.stringify(input, null, 2);
  const preview = inputStr.split('\n').slice(0, 2).join('\n');

  return (
    <div className="my-2 border border-border rounded-md overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-surface-hover transition-colors"
      >
        <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${colorClass}`}>{name}</span>
        <span className="text-muted flex-1 text-left truncate font-mono">
          {!expanded && preview.slice(0, 80)}
        </span>
        <span className="text-muted">{expanded ? '▼' : '▶'}</span>
      </button>
      {expanded && (
        <pre className="px-3 py-2 bg-background text-xs text-muted overflow-x-auto border-t border-border font-mono leading-relaxed">
          {inputStr}
        </pre>
      )}
    </div>
  );
}
