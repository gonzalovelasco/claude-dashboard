'use client';

import useSWR from 'swr';

type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

interface SecurityFinding {
  severity: Severity;
  category: string;
  title: string;
  description: string;
  recommendation?: string;
  evidence?: string;
  source?: string;
}

interface SecurityReport {
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  findings: SecurityFinding[];
  stats: {
    sessionsScanned: number;
    riskyBashCommands: number;
    secretsDetected: number;
    hooksBlocked: number;
    mcpServersConfigured: number;
    sandboxViolations: number;
  };
  hookCoverage: {
    blocksEnvWrites: boolean;
    blocksEnvEdits: boolean;
    hasAutoLint: boolean;
    hasNotification: boolean;
  };
  riskyCommands: Array<{ command: string; project: string; timestamp: number }>;
  detectedSecrets: Array<{ type: string; project: string; preview: string; timestamp: number }>;
}

const SEVERITY_STYLES: Record<Severity, { bg: string; text: string; border: string }> = {
  critical: { bg: 'bg-error/15', text: 'text-error', border: 'border-error/30' },
  high: { bg: 'bg-error/10', text: 'text-error/90', border: 'border-error/20' },
  medium: { bg: 'bg-warning/15', text: 'text-warning', border: 'border-warning/30' },
  low: { bg: 'bg-accent/10', text: 'text-accent', border: 'border-accent/20' },
  info: { bg: 'bg-success/10', text: 'text-success', border: 'border-success/20' },
};

const RISK_LEVEL_STYLES = {
  critical: { bg: 'bg-error/20', text: 'text-error', label: 'Critical' },
  high: { bg: 'bg-error/15', text: 'text-error/90', label: 'High' },
  medium: { bg: 'bg-warning/15', text: 'text-warning', label: 'Medium' },
  low: { bg: 'bg-success/15', text: 'text-success', label: 'Low' },
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

function shortenPath(p: string): string {
  if (!p) return '';
  const parts = p.split('/');
  if (parts.length <= 4) return p;
  return `.../${parts.slice(-3).join('/')}`;
}

function formatRelative(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function SecurityPage() {
  const { data: report, isLoading } = useSWR<SecurityReport>('/api/security', fetcher, {
    refreshInterval: 60000,
  });

  if (isLoading || !report) {
    return (
      <div className="p-6">
        <h2 className="text-2xl font-bold text-foreground mb-2">Security</h2>
        <div className="flex items-center gap-3 py-12 justify-center">
          <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-muted text-sm">Auditing your Claude Code setup...</span>
        </div>
      </div>
    );
  }

  const riskStyle = RISK_LEVEL_STYLES[report.riskLevel];

  const findingsByCategory = new Map<string, SecurityFinding[]>();
  for (const f of report.findings) {
    const list = findingsByCategory.get(f.category) || [];
    list.push(f);
    findingsByCategory.set(f.category, list);
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Security</h2>
        <p className="text-sm text-muted mt-1">
          Audit of Claude Code permissions, risky operations, secrets exposure, and protective hooks
        </p>
      </div>

      {/* Risk Score Banner */}
      <div className={`rounded-lg p-6 mb-6 border ${riskStyle.bg} ${riskStyle.text} border-current/30`}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider opacity-70 mb-1">Overall Risk</p>
            <p className="text-3xl font-bold">{riskStyle.label}</p>
            <p className="text-xs opacity-70 mt-1">
              {report.findings.filter((f) => f.severity !== 'info').length} issues across {findingsByCategory.size} categories
            </p>
          </div>
          <div className="text-right">
            <div className="text-5xl font-bold">{report.riskScore}</div>
            <p className="text-xs opacity-70">/ 100</p>
          </div>
        </div>
        <div className="mt-4 h-2 bg-background/40 rounded-full overflow-hidden">
          <div
            className="h-full bg-current rounded-full transition-all"
            style={{ width: `${report.riskScore}%` }}
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <Stat label="Sessions Scanned" value={report.stats.sessionsScanned} />
        <Stat label="Risky Commands" value={report.stats.riskyBashCommands} error={report.stats.riskyBashCommands > 0} />
        <Stat label="Secrets Detected" value={report.stats.secretsDetected} error={report.stats.secretsDetected > 0} />
        <Stat label="Hooks Blocked" value={report.stats.hooksBlocked} accent={report.stats.hooksBlocked > 0} />
        <Stat label="MCP Servers" value={report.stats.mcpServersConfigured} />
        <Stat label="Sandbox Violations" value={report.stats.sandboxViolations} error={report.stats.sandboxViolations > 0} />
      </div>

      {/* Hook Coverage */}
      <div className="bg-surface border border-border rounded-lg p-4 mb-6">
        <h3 className="text-sm font-medium text-foreground mb-3">Protective Hook Coverage</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <CoverageBadge label=".env Write Block" enabled={report.hookCoverage.blocksEnvWrites} />
          <CoverageBadge label=".env Edit Block" enabled={report.hookCoverage.blocksEnvEdits} />
          <CoverageBadge label="Auto-lint on Edit" enabled={report.hookCoverage.hasAutoLint} />
          <CoverageBadge label="Notifications" enabled={report.hookCoverage.hasNotification} />
        </div>
      </div>

      {/* Findings */}
      {report.findings.length > 0 && (
        <div className="mb-6">
          <h3 className="text-lg font-bold text-foreground mb-3">Findings</h3>
          <div className="space-y-3">
            {report.findings.map((f, i) => {
              const style = SEVERITY_STYLES[f.severity];
              return (
                <div key={i} className={`rounded-lg p-4 border ${style.bg} ${style.border}`}>
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${style.text} bg-background/40`}>
                        {f.severity}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-muted">{f.category}</span>
                      <h4 className="text-sm font-medium text-foreground">{f.title}</h4>
                    </div>
                  </div>
                  <p className="text-xs text-foreground/80 leading-relaxed mt-1.5">{f.description}</p>
                  {f.recommendation && (
                    <p className="text-xs text-foreground/70 mt-2">
                      <span className="font-medium">Fix:</span> {f.recommendation}
                    </p>
                  )}
                  {f.evidence && (
                    <pre className="text-[11px] bg-background border border-border rounded p-2 mt-2 overflow-x-auto font-mono text-muted">
                      {f.evidence}
                    </pre>
                  )}
                  {f.source && <p className="text-[10px] text-muted mt-2">{shortenPath(f.source)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Risky Commands Detail */}
      {report.riskyCommands.length > 0 && (
        <div className="bg-surface border border-border rounded-lg p-4 mb-6">
          <h3 className="text-sm font-medium text-foreground mb-3">
            Risky Commands Run ({report.riskyCommands.length})
          </h3>
          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {report.riskyCommands.map((c, i) => (
              <div key={i} className="bg-background border border-border/50 rounded p-2">
                <pre className="text-[11px] text-error/80 font-mono whitespace-pre-wrap break-all">{c.command}</pre>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] text-muted">{shortenPath(c.project)}</span>
                  <span className="text-[10px] text-muted/60">·</span>
                  <span className="text-[10px] text-muted">{formatRelative(c.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Secrets Detail */}
      {report.detectedSecrets.length > 0 && (
        <div className="bg-error/5 border border-error/30 rounded-lg p-4 mb-6">
          <h3 className="text-sm font-medium text-error mb-1">⚠️ Secrets Detected in Session History</h3>
          <p className="text-xs text-error/80 mb-3">
            These secret-like patterns were found in your session JSONL files. Rotate any exposed credentials.
          </p>
          <div className="space-y-1.5">
            {report.detectedSecrets.map((s, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="text-[10px] bg-error/20 text-error px-2 py-0.5 rounded font-medium">{s.type}</span>
                <span className="font-mono text-muted">{s.preview}</span>
                <span className="text-[10px] text-muted ml-auto">{shortenPath(s.project)}</span>
                <span className="text-[10px] text-muted">{formatRelative(s.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent, error }: { label: string; value: string | number; accent?: boolean; error?: boolean }) {
  return (
    <div className="bg-surface border border-border rounded-lg p-3">
      <p className="text-[10px] text-muted uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-xl font-bold ${accent ? 'text-accent' : error ? 'text-error' : 'text-foreground'}`}>{value}</p>
    </div>
  );
}

function CoverageBadge({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded border ${
      enabled ? 'bg-success/10 border-success/30 text-success' : 'bg-muted/10 border-border text-muted'
    }`}>
      <span className="text-base">{enabled ? '✓' : '○'}</span>
      <span className="text-xs">{label}</span>
    </div>
  );
}
