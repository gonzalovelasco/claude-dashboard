'use client';

import { useState, useEffect } from 'react';

type Range = 'week' | 'month' | '3months' | 'today';

interface ActivityReport {
  range: { from: number; to: number };
  sessionCount: number;
  projectsWorkedOn: Array<{ project: string; sessionCount: number }>;
  toolUsage: Array<{ name: string; count: number }>;
  totalApiCalls: number;
  totalOutputTokens: number;
  totalCost: number;
  totalFailures: number;
  filesCreated: string[];
  filesEdited: Array<{ path: string; count: number }>;
  bashCommands: Array<{ command: string; count: number }>;
  agentsSpawned: Array<{ name: string; count: number }>;
  skillsInvoked: Array<{ name: string; count: number }>;
  topPrompts: Array<{ prompt: string; project: string; timestamp: number }>;
  configChanges: Array<{ project: string; type: string; name: string; mtime: number }>;
}

const RANGES: Array<{ value: Range; label: string; days: number }> = [
  { value: 'today', label: 'Today', days: 1 },
  { value: 'week', label: 'Last Week', days: 7 },
  { value: 'month', label: 'Last Month', days: 30 },
  { value: '3months', label: '3 Months', days: 90 },
];

function shortenPath(p: string): string {
  const parts = p.split('/');
  if (parts.length <= 4) return p;
  return `.../${parts.slice(-3).join('/')}`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString();
}

function formatRelative(ts: number): string {
  const now = Date.now();
  const seconds = Math.floor((now - ts) / 1000);
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function ActivityPage() {
  const [range, setRange] = useState<Range>('week');
  const [report, setReport] = useState<ActivityReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const days = RANGES.find((r) => r.value === range)?.days || 7;
    const from = Date.now() - days * 24 * 60 * 60 * 1000;
    fetch(`/api/activity?from=${from}`)
      .then((r) => r.json())
      .then((data) => {
        setReport(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [range]);

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Activity</h2>
        <p className="text-sm text-muted mt-1">Summary of your Claude Code work over time</p>
      </div>

      {/* Range selector */}
      <div className="flex rounded-md border border-border overflow-hidden mb-6 w-fit">
        {RANGES.map((r, i) => (
          <button
            key={r.value}
            onClick={() => setRange(r.value)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              i > 0 ? 'border-l border-border' : ''
            } ${range === r.value ? 'bg-accent text-background' : 'bg-surface text-muted hover:text-foreground'}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center gap-3 py-12 justify-center">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-muted text-sm">Analyzing your activity...</span>
        </div>
      )}

      {!loading && report && (
        <>
          {/* Stats overview */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
            <Stat label="Sessions" value={report.sessionCount} />
            <Stat label="Projects" value={report.projectsWorkedOn.length} />
            <Stat label="API Calls" value={report.totalApiCalls.toLocaleString()} />
            <Stat label="Output Tokens" value={report.totalOutputTokens.toLocaleString()} />
            <Stat label="Est. Cost" value={`$${report.totalCost.toFixed(2)}`} accent />
            <Stat label="Failures" value={report.totalFailures} error={report.totalFailures > 0} />
          </div>

          {report.sessionCount === 0 && (
            <div className="text-center text-muted py-12">
              <p>No activity in this period</p>
            </div>
          )}

          {report.sessionCount > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Projects worked on */}
              <Section title="Projects Worked On">
                <div className="space-y-1.5">
                  {report.projectsWorkedOn.map((p) => (
                    <div key={p.project} className="flex items-center justify-between text-xs">
                      <span className="text-foreground truncate">{shortenPath(p.project)}</span>
                      <span className="text-muted shrink-0 ml-2">{p.sessionCount} session{p.sessionCount !== 1 ? 's' : ''}</span>
                    </div>
                  ))}
                </div>
              </Section>

              {/* Tool usage */}
              <Section title="Top Tools Used">
                <div className="space-y-1.5">
                  {report.toolUsage.slice(0, 15).map((t) => {
                    const max = report.toolUsage[0]?.count || 1;
                    const pct = (t.count / max) * 100;
                    return (
                      <div key={t.name} className="text-xs">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-foreground">{t.name}</span>
                          <span className="text-muted">{t.count}</span>
                        </div>
                        <div className="h-1 bg-border rounded-full overflow-hidden">
                          <div className="h-full bg-accent rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>

              {/* Bash commands */}
              {report.bashCommands.length > 0 && (
                <Section title="Bash Commands">
                  <div className="flex flex-wrap gap-1.5">
                    {report.bashCommands.map((c) => (
                      <span key={c.command} className="text-[11px] bg-background border border-border px-2 py-1 rounded text-foreground/80 font-mono">
                        {c.command} <span className="text-muted">×{c.count}</span>
                      </span>
                    ))}
                  </div>
                </Section>
              )}

              {/* Agents spawned */}
              {report.agentsSpawned.length > 0 && (
                <Section title="Agents Spawned">
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {report.agentsSpawned.map((a) => (
                      <div key={a.name} className="flex items-start justify-between gap-2 text-xs">
                        <span className="text-foreground/80 line-clamp-1">{a.name}</span>
                        <span className="text-[10px] bg-cyan-900/20 text-cyan-400 px-1.5 py-0.5 rounded shrink-0">{a.count}</span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Files edited */}
              {report.filesEdited.length > 0 && (
                <Section title="Most Edited Files">
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {report.filesEdited.slice(0, 15).map((f) => (
                      <div key={f.path} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-foreground/80 truncate font-mono text-[11px]">{shortenPath(f.path)}</span>
                        <span className="text-[10px] text-muted shrink-0">{f.count}x</span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Files created */}
              {report.filesCreated.length > 0 && (
                <Section title={`Files Created (${report.filesCreated.length})`}>
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {report.filesCreated.slice(0, 20).map((f) => (
                      <div key={f} className="text-xs text-foreground/80 truncate font-mono text-[11px]">
                        {shortenPath(f)}
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Configuration changes */}
              {report.configChanges.length > 0 && (
                <Section title="Configuration Changes">
                  <div className="space-y-1.5">
                    {report.configChanges.map((c, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                            c.type === 'agent' ? 'bg-cyan-900/20 text-cyan-400' :
                            c.type === 'skill' ? 'bg-purple-900/20 text-purple-400' :
                            'bg-yellow-900/20 text-yellow-400'
                          }`}>
                            {c.type}
                          </span>
                          <span className="text-foreground truncate">{c.name}</span>
                          <span className="text-[10px] text-muted">in {c.project}</span>
                        </div>
                        <span className="text-[10px] text-muted shrink-0">{formatRelative(c.mtime)}</span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Skills invoked */}
              {report.skillsInvoked.length > 0 && (
                <Section title="Skills Used">
                  <div className="flex flex-wrap gap-1.5">
                    {report.skillsInvoked.map((s) => (
                      <span key={s.name} className="text-xs bg-purple-900/20 text-purple-400 px-2 py-1 rounded">
                        /{s.name} <span className="text-purple-300/60">×{s.count}</span>
                      </span>
                    ))}
                  </div>
                </Section>
              )}

              {/* Recent prompts */}
              <Section title="Recent Prompts" wide>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {report.topPrompts.map((p, i) => (
                    <div key={i} className="border-l-2 border-border pl-3 py-1">
                      <p className="text-xs text-foreground/80 line-clamp-2 leading-relaxed">{p.prompt}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-muted">{shortenPath(p.project)}</span>
                        <span className="text-[10px] text-muted/60">·</span>
                        <span className="text-[10px] text-muted">{formatDate(p.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value, accent, error }: { label: string; value: string | number; accent?: boolean; error?: boolean }) {
  return (
    <div className="bg-surface border border-border rounded-lg p-4">
      <p className="text-[10px] text-muted uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-xl font-bold ${accent ? 'text-accent' : error ? 'text-error' : 'text-foreground'}`}>{value}</p>
    </div>
  );
}

function Section({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`bg-surface border border-border rounded-lg p-4 ${wide ? 'lg:col-span-2' : ''}`}>
      <h3 className="text-sm font-medium text-foreground mb-3">{title}</h3>
      {children}
    </div>
  );
}
