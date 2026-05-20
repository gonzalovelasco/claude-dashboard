'use client';

import { useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { SessionSummary } from '@/lib/types';

function timeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function shortenPath(path: string): string {
  const parts = path.split('/');
  if (parts.length <= 3) return path;
  return `.../${parts.slice(-2).join('/')}`;
}

function contextBarColor(percent: number): string {
  if (percent > 85) return 'bg-error';
  if (percent > 60) return 'bg-warning';
  return 'bg-success';
}

interface SessionCardProps {
  session: SessionSummary;
  onRenamed?: () => void;
}

export function SessionCard({ session, onRenamed }: SessionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(session.name || session.sessionId.slice(0, 8));
  const [opening, setOpening] = useState(false);
  const [isFavorite, setIsFavorite] = useState(session.isFavorite || false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleRename = useCallback(async () => {
    const trimmed = editName.trim();
    if (!trimmed || trimmed === session.name) {
      setIsEditing(false);
      return;
    }

    await fetch(`/api/sessions/${session.sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    });

    setIsEditing(false);
    onRenamed?.();
  }, [editName, session.sessionId, session.name, onRenamed]);

  const handleOpen = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOpening(true);
      try {
        await fetch(`/api/sessions/${session.sessionId}/open`, { method: 'POST' });
      } finally {
        setTimeout(() => setOpening(false), 2000);
      }
    },
    [session.sessionId]
  );

  const handleEditClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setEditName(session.name || session.sessionId.slice(0, 8));
      setIsEditing(true);
      setTimeout(() => inputRef.current?.select(), 0);
    },
    [session.name, session.sessionId]
  );

  const handleToggleFavorite = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const res = await fetch(`/api/sessions/${session.sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggleFavorite' }),
      });
      const data = await res.json();
      setIsFavorite(data.isFavorite);
      onRenamed?.(); // refresh list
    },
    [session.sessionId, onRenamed]
  );

  return (
    <Link href={`/sessions/${session.sessionId}`} className="block">
      <div className="bg-surface border border-border rounded-lg p-4 hover:bg-surface-hover hover:border-accent/30 transition-all cursor-pointer group relative">
        {/* Action buttons — star always visible when favorited, others on hover */}
        <div className={`absolute top-2.5 right-2.5 flex items-center gap-1 transition-opacity z-10 ${isFavorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
          <button
            onClick={handleToggleFavorite}
            className={`p-1.5 rounded-md border transition-colors ${
              isFavorite
                ? 'bg-yellow-900/30 border-yellow-700 text-yellow-400'
                : 'bg-background/80 border-border text-muted hover:text-yellow-400 hover:border-yellow-700'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
          <button
            onClick={handleEditClick}
            className="p-1.5 rounded-md bg-background/80 border border-border hover:border-accent text-muted hover:text-accent transition-colors"
            title="Rename session"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              <path d="m15 5 4 4" />
            </svg>
          </button>
          <button
            onClick={handleOpen}
            disabled={opening}
            className="p-1.5 rounded-md bg-background/80 border border-border hover:border-success text-muted hover:text-success transition-colors disabled:opacity-50"
            title="Open in Terminal"
          >
            {opening ? (
              <span className="text-[10px] text-accent px-1">Opening...</span>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 17 10 11 4 5" />
                <line x1="12" y1="19" x2="20" y2="19" />
              </svg>
            )}
          </button>
        </div>

        {/* Header row */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            {session.isLive && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  session.status === 'waiting_for_user'
                    ? 'bg-warning animate-pulse'
                    : session.status === 'thinking'
                      ? 'bg-success animate-pulse'
                      : 'bg-success animate-pulse'
                }`}
              />
            )}
            {isEditing ? (
              <input
                ref={inputRef}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRename();
                  if (e.key === 'Escape') setIsEditing(false);
                }}
                onBlur={handleRename}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                className="text-sm font-medium bg-background border border-accent rounded px-1.5 py-0.5 text-foreground focus:outline-none w-48"
                autoFocus
              />
            ) : (
              <h3 className="text-sm font-medium text-foreground truncate group-hover:text-accent transition-colors">
                {session.name || session.sessionId.slice(0, 8)}
              </h3>
            )}
            {session.isLive && session.status && !isEditing && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                  session.status === 'waiting_for_user'
                    ? 'bg-warning/15 text-warning'
                    : session.status === 'thinking'
                      ? 'bg-success/15 text-success'
                      : 'bg-muted/15 text-muted'
                }`}
              >
                {session.status === 'waiting_for_user'
                  ? 'Waiting for input'
                  : session.status === 'thinking'
                    ? 'Thinking...'
                    : 'Idle'}
              </span>
            )}
            {session.permissionMode === 'plan' && !isEditing && (
              <span className="text-[10px] px-1.5 py-0.5 rounded shrink-0 bg-purple-900/20 text-purple-400">
                Plan mode
              </span>
            )}
          </div>
          {!isEditing && <span className="text-xs text-muted shrink-0">{timeAgo(session.lastActivity)}</span>}
        </div>

        {/* Summary */}
        {(session.summary || session.firstMessage) && (
          <p className="text-xs text-muted mb-3 line-clamp-2 leading-relaxed">
            {session.summary || session.firstMessage}
          </p>
        )}

        {/* Footer row */}
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="truncate max-w-[200px]" title={session.project}>
            {shortenPath(session.project)}
          </span>
          {session.model && <span className="text-[10px] text-muted/70">{session.model}</span>}
          <span className="ml-auto">{session.messageCount} msgs</span>
        </div>

        {/* Context % bar */}
        {session.isLive && session.contextPercent != null && (
          <div className="mt-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between text-[10px] text-muted mb-1">
              <span>Context</span>
              <span>{session.contextPercent}%</span>
            </div>
            <div className="h-1.5 bg-border rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${contextBarColor(session.contextPercent)}`}
                style={{ width: `${Math.min(100, session.contextPercent)}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </Link>
  );
}
