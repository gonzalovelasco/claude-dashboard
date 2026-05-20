'use client';

import { useState } from 'react';
import { useProjects } from '@/hooks/useProjects';

interface Recommendation {
  category: string;
  title: string;
  description: string;
  priority: string;
  detectedPattern?: string;
  example?: string;
}

interface SessionPatterns {
  repeatedPrompts: Array<{ prompt: string; count: number }>;
  commonIntents: string[];
  topKeywords: Array<{ word: string; count: number }>;
  sessionCount: number;
}

const CATEGORY_STYLES: Record<string, { bg: string; text: string }> = {
  agent: { bg: 'bg-cyan-900/20', text: 'text-cyan-400' },
  workflow: { bg: 'bg-green-900/20', text: 'text-green-400' },
  skill: { bg: 'bg-purple-900/20', text: 'text-purple-400' },
  hook: { bg: 'bg-yellow-900/20', text: 'text-yellow-400' },
  memory: { bg: 'bg-accent/15', text: 'text-accent' },
  general: { bg: 'bg-muted/15', text: 'text-muted' },
};

const PRIORITY_STYLES: Record<string, string> = {
  high: 'bg-error/15 text-error',
  medium: 'bg-warning/15 text-warning',
  low: 'bg-success/15 text-success',
};

export default function RecommendationsPage() {
  const { projects, isLoading: projectsLoading } = useProjects();
  const [selectedProject, setSelectedProject] = useState('');
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [patterns, setPatterns] = useState<SessionPatterns | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedExample, setExpandedExample] = useState<number | null>(null);

  const handleAnalyze = async () => {
    if (!selectedProject) return;
    setLoading(true);
    setError(null);
    setRecommendations([]);

    try {
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: selectedProject }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Failed to generate recommendations');
        return;
      }

      setRecommendations(data.recommendations || []);
      setPatterns(data.patterns || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Recommendations</h2>
        <p className="text-sm text-muted mt-1">
          AI-powered analysis of your project to suggest skills, agents, hooks, and configuration improvements
        </p>
      </div>

      {/* Project selector + analyze button */}
      <div className="flex items-end gap-3 mb-6">
        <div className="flex-1 max-w-md">
          <label className="block text-xs text-muted mb-1">Select Project</label>
          <select
            value={selectedProject}
            onChange={(e) => {
              setSelectedProject(e.target.value);
              setRecommendations([]);
              setError(null);
            }}
            className="w-full bg-surface border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
            disabled={projectsLoading}
          >
            <option value="">Choose a project...</option>
            {projects.map((p) => (
              <option key={p.path} value={p.path}>
                {p.name} — {p.agentCount} agents, {p.skillCount} skills
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={handleAnalyze}
          disabled={!selectedProject || loading}
          className="bg-accent hover:bg-accent-hover text-background font-medium py-2 px-5 rounded-md text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Analyzing...' : 'Analyze Project'}
        </button>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center gap-3 py-12 justify-center">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-muted text-sm">Analyzing your project configuration with Claude...</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-error/10 border border-error/30 rounded-lg p-4 mb-6">
          <p className="text-sm text-error">{error}</p>
          {error.includes('.env.local') && (
            <p className="text-xs text-muted mt-2">
              Add your API key to <code className="bg-background px-1.5 py-0.5 rounded">.env.local</code> in the project root: <code className="bg-background px-1.5 py-0.5 rounded">ANTHROPIC_API_KEY=sk-ant-...</code>
            </p>
          )}
        </div>
      )}

      {/* Detected Patterns */}
      {patterns && !loading && (
        <div className="bg-surface border border-border rounded-lg p-4 mb-6">
          <h3 className="text-sm font-medium text-foreground mb-3">Detected Patterns</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-[10px] text-muted uppercase tracking-wider mb-1">Sessions Analyzed</p>
              <p className="text-lg font-bold text-foreground">{patterns.sessionCount}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted uppercase tracking-wider mb-1">Top Keywords</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {patterns.topKeywords.slice(0, 8).map((k) => (
                  <span key={k.word} className="text-[10px] bg-background text-foreground/70 px-1.5 py-0.5 rounded border border-border">
                    {k.word} ({k.count})
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] text-muted uppercase tracking-wider mb-1">Repeated Prompts</p>
              {patterns.repeatedPrompts.length > 0 ? (
                <div className="space-y-1 mt-1">
                  {patterns.repeatedPrompts.slice(0, 3).map((p, i) => (
                    <p key={i} className="text-[10px] text-warning truncate">{p.count}x: {p.prompt}</p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted mt-1">No repeated prompts detected</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {recommendations.length > 0 && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <p className="text-xs text-muted">{recommendations.length} recommendations</p>
            <div className="flex gap-2">
              {['high', 'medium', 'low'].map((p) => {
                const count = recommendations.filter((r) => r.priority === p).length;
                if (count === 0) return null;
                return (
                  <span key={p} className={`text-[10px] px-1.5 py-0.5 rounded ${PRIORITY_STYLES[p]}`}>
                    {count} {p}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {recommendations.map((rec, i) => {
              const catStyle = CATEGORY_STYLES[rec.category] || CATEGORY_STYLES.general;
              return (
                <div key={i} className="bg-surface border border-border rounded-lg p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${catStyle.bg} ${catStyle.text}`}>
                        {rec.category}
                      </span>
                      <h3 className="text-sm font-medium text-foreground">{rec.title}</h3>
                    </div>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${PRIORITY_STYLES[rec.priority] || ''}`}>
                      {rec.priority}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{rec.description}</p>
                  {rec.detectedPattern && (
                    <p className="text-[10px] text-warning/80 mt-1.5 flex items-center gap-1">
                      <span>Pattern:</span> {rec.detectedPattern}
                    </p>
                  )}
                  {rec.example && (
                    <div className="mt-2">
                      <button
                        onClick={() => setExpandedExample(expandedExample === i ? null : i)}
                        className="text-[10px] text-accent hover:text-accent-hover transition-colors"
                      >
                        {expandedExample === i ? 'Hide example' : 'Show example'}
                      </button>
                      {expandedExample === i && (
                        <pre className="mt-2 bg-background border border-border rounded p-3 text-xs text-foreground/80 overflow-x-auto whitespace-pre-wrap">
                          {rec.example}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && recommendations.length === 0 && selectedProject && (
        <div className="text-center text-muted py-12">
          <p>Click &quot;Analyze Project&quot; to get AI-powered recommendations</p>
        </div>
      )}

      {!selectedProject && !projectsLoading && (
        <div className="text-center text-muted py-12">
          <p>Select a project to analyze its Claude Code configuration</p>
        </div>
      )}
    </div>
  );
}
