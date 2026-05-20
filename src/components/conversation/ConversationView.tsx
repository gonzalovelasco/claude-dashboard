'use client';

import { useRef, useEffect, useState } from 'react';
import { useConversation } from '@/hooks/useConversation';
import { MessageBubble } from './MessageBubble';
import type { SessionAnalytics } from '@/lib/types';

function AnalyticsPanel({ analytics }: { analytics: SessionAnalytics }) {
  const [showFailures, setShowFailures] = useState(false);

  return (
    <div className="border-b border-border px-6 py-3 bg-surface/50 shrink-0">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-3">
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">API Calls</p>
          <p className="text-sm font-bold text-foreground">{analytics.apiCalls.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">Output Tokens</p>
          <p className="text-sm font-bold text-foreground">{analytics.totalOutputTokens.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">Cache Read</p>
          <p className="text-sm font-bold text-foreground">{analytics.totalCacheReadTokens.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">Est. Cost</p>
          <p className="text-sm font-bold text-accent">${analytics.estimatedCost.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">Failures</p>
          <p className={`text-sm font-bold ${analytics.failures.length > 0 ? 'text-error' : 'text-success'}`}>
            {analytics.failures.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-muted uppercase tracking-wider">Tools Used</p>
          <p className="text-sm font-bold text-foreground">{analytics.toolUsage.length}</p>
        </div>
      </div>

      {/* Tool usage bar chart */}
      <div className="flex flex-wrap gap-1.5 mb-2">
        {analytics.toolUsage.slice(0, 12).map((tool) => (
          <span key={tool.name} className="text-[10px] bg-background border border-border px-1.5 py-0.5 rounded text-foreground/70">
            {tool.name} <span className="text-muted">({tool.count})</span>
          </span>
        ))}
      </div>

      {/* Agents & Skills */}
      <div className="flex flex-wrap gap-1.5">
        {analytics.agentsSpawned.map((agent) => (
          <span key={agent} className="text-[10px] bg-cyan-900/20 text-cyan-400 px-1.5 py-0.5 rounded">
            Agent: {agent}
          </span>
        ))}
        {analytics.skillsUsed.map((skill) => (
          <span key={skill} className="text-[10px] bg-purple-900/20 text-purple-400 px-1.5 py-0.5 rounded">
            Skill: {skill}
          </span>
        ))}
      </div>

      {/* Failures detail */}
      {analytics.failures.length > 0 && (
        <div className="mt-2">
          <button
            onClick={() => setShowFailures(!showFailures)}
            className="text-[10px] text-error hover:text-error/80 transition-colors"
          >
            {showFailures ? 'Hide' : 'Show'} {analytics.failures.length} failures
          </button>
          {showFailures && (
            <div className="mt-1 space-y-1">
              {analytics.failures.slice(0, 10).map((f, i) => (
                <p key={i} className="text-[10px] text-error/70 font-mono truncate">{f.message}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ConversationView({ sessionId }: { sessionId: string }) {
  const { conversation, isLoading, error } = useConversation(sessionId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [hideSidechains, setHideSidechains] = useState(true);
  const [showAnalytics, setShowAnalytics] = useState(true);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [conversation?.messages, autoScroll]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted animate-pulse">Loading conversation...</div>
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-error">Failed to load conversation</div>
      </div>
    );
  }

  const messages = hideSidechains
    ? conversation.messages.filter((m) => !m.isSidechain)
    : conversation.messages;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-border px-6 py-3 flex items-center justify-between shrink-0">
        <div>
          <h3 className="text-sm font-medium text-foreground">{conversation.project}</h3>
          <div className="flex items-center gap-3 mt-0.5">
            {conversation.gitBranch && (
              <span className="text-xs bg-accent/10 text-accent px-1.5 py-0.5 rounded">{conversation.gitBranch}</span>
            )}
            {conversation.version && <span className="text-[10px] text-muted">v{conversation.version}</span>}
            <span className="text-[10px] text-muted">{messages.length} messages</span>
            {conversation.analytics && (
              <span className="text-[10px] text-accent">${conversation.analytics.estimatedCost.toFixed(2)}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAnalytics(!showAnalytics)}
            className={`text-xs px-2 py-1 rounded border ${
              showAnalytics ? 'border-accent text-accent' : 'border-border text-muted'
            }`}
          >
            Analytics
          </button>
          <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={hideSidechains}
              onChange={(e) => setHideSidechains(e.target.checked)}
              className="rounded"
            />
            Hide sidechains
          </label>
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`text-xs px-2 py-1 rounded border ${
              autoScroll ? 'border-accent text-accent' : 'border-border text-muted'
            }`}
          >
            Auto-scroll {autoScroll ? 'on' : 'off'}
          </button>
        </div>
      </div>

      {/* Analytics Panel */}
      {showAnalytics && conversation.analytics && (
        <AnalyticsPanel analytics={conversation.analytics} />
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-4">
        {messages.map((message) => (
          <MessageBubble key={message.uuid} message={message} />
        ))}
      </div>
    </div>
  );
}
