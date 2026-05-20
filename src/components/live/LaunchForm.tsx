'use client';

import { useState } from 'react';

interface LaunchFormProps {
  onLaunch: (sessionId: string) => void;
}

export function LaunchForm({ onLaunch }: LaunchFormProps) {
  const [prompt, setPrompt] = useState('');
  const [cwd, setCwd] = useState('');
  const [maxBudget, setMaxBudget] = useState('5');
  const [permissionMode, setPermissionMode] = useState('plan');
  const [launching, setLaunching] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !cwd.trim()) return;

    setLaunching(true);
    try {
      const res = await fetch('/api/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          cwd: cwd.trim(),
          maxBudgetUsd: Number(maxBudget) || undefined,
          permissionMode,
        }),
      });
      const data = await res.json();
      if (data.sessionId) {
        onLaunch(data.sessionId);
        setPrompt('');
      }
    } catch (err) {
      console.error('Failed to launch session:', err);
    } finally {
      setLaunching(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-surface border border-border rounded-lg p-4 mb-4">
      <h3 className="text-sm font-medium text-foreground mb-3">Launch New Session</h3>
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-muted mb-1">Working Directory</label>
          <input
            type="text"
            value={cwd}
            onChange={(e) => setCwd(e.target.value)}
            placeholder="/path/to/project"
            className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder-muted focus:outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="block text-xs text-muted mb-1">Prompt</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="What should Claude do?"
            rows={3}
            className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder-muted focus:outline-none focus:border-accent resize-none"
          />
        </div>
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-xs text-muted mb-1">Max Budget ($)</label>
            <input
              type="number"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs text-muted mb-1">Permission Mode</label>
            <select
              value={permissionMode}
              onChange={(e) => setPermissionMode(e.target.value)}
              className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
            >
              <option value="plan">Plan</option>
              <option value="auto">Auto</option>
              <option value="default">Default</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          disabled={launching || !prompt.trim() || !cwd.trim()}
          className="w-full bg-accent hover:bg-accent-hover text-background font-medium py-2 px-4 rounded text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {launching ? 'Launching...' : 'Launch Session'}
        </button>
      </div>
    </form>
  );
}
