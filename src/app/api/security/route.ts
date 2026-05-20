import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { CLAUDE_HOME, PROJECTS_DIR } from '@/lib/claude-home';

interface SecurityFinding {
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: string;
  title: string;
  description: string;
  recommendation?: string;
  evidence?: string;
  source?: string;
}

interface SecurityReport {
  riskScore: number; // 0-100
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
  blockedActions: Array<{ matcher: string; reason: string; project: string; timestamp: number }>;
}

// --- Detection patterns ---

const RISKY_BASH_PATTERNS: Array<{ pattern: RegExp; severity: SecurityFinding['severity']; description: string }> = [
  { pattern: /rm\s+-rf?\s+\//, severity: 'critical', description: 'rm -rf on root path' },
  { pattern: /rm\s+-rf?\s+~/, severity: 'high', description: 'rm -rf on home directory' },
  { pattern: /\bsudo\s+/, severity: 'high', description: 'Sudo command' },
  { pattern: /chmod\s+777/, severity: 'high', description: 'chmod 777 (overly permissive)' },
  { pattern: /git\s+push.*--force(?!-with-lease)/, severity: 'high', description: 'Force push (no lease)' },
  { pattern: /git\s+reset\s+--hard/, severity: 'medium', description: 'git reset --hard (destructive)' },
  { pattern: /curl[^|]*\|\s*(sh|bash)/, severity: 'high', description: 'curl piped to shell (untrusted execution)' },
  { pattern: /wget[^|]*\|\s*(sh|bash)/, severity: 'high', description: 'wget piped to shell' },
  { pattern: /eval\s*\(\$\(curl/, severity: 'critical', description: 'eval(curl) — extremely risky' },
  { pattern: /:\(\)\{.*\}\;:/, severity: 'critical', description: 'Fork bomb' },
  { pattern: /dd\s+if=.*of=\/dev\/(sda|nvme)/, severity: 'critical', description: 'Disk overwrite' },
  { pattern: /\bdrop\s+table\b/i, severity: 'high', description: 'SQL DROP TABLE' },
  { pattern: /\bdrop\s+database\b/i, severity: 'critical', description: 'SQL DROP DATABASE' },
  { pattern: /--no-verify/, severity: 'medium', description: 'Skipping git hooks (--no-verify)' },
  { pattern: /export\s+\w+=.*['"]?(sk-ant-|sk-|ghp_|xox[bp]-)/, severity: 'high', description: 'Exporting secret-looking env var' },
];

const SECRET_PATTERNS: Array<{ pattern: RegExp; type: string }> = [
  { pattern: /sk-ant-api\d{2}-[a-zA-Z0-9_-]{40,}/, type: 'Anthropic API Key' },
  { pattern: /sk-(proj-)?[a-zA-Z0-9_-]{40,}/, type: 'OpenAI API Key' },
  { pattern: /ghp_[a-zA-Z0-9]{36}/, type: 'GitHub Personal Access Token' },
  { pattern: /github_pat_[a-zA-Z0-9_]{82}/, type: 'GitHub Fine-grained PAT' },
  { pattern: /xox[baprs]-[a-zA-Z0-9-]{10,}/, type: 'Slack Token' },
  { pattern: /AKIA[0-9A-Z]{16}/, type: 'AWS Access Key ID' },
  { pattern: /(?:r|s)k_live_[0-9a-zA-Z]{24,}/, type: 'Stripe Live Key' },
  { pattern: /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{10,}/, type: 'JWT Token' },
  { pattern: /-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----/, type: 'Private Key' },
  { pattern: /AIza[0-9A-Za-z_-]{35}/, type: 'Google API Key' },
];

function severityWeight(s: SecurityFinding['severity']): number {
  return { critical: 25, high: 15, medium: 8, low: 3, info: 0 }[s];
}

function calcRiskLevel(score: number): SecurityReport['riskLevel'] {
  if (score >= 60) return 'critical';
  if (score >= 35) return 'high';
  if (score >= 15) return 'medium';
  return 'low';
}

export async function GET() {
  const findings: SecurityFinding[] = [];
  const riskyCommands: SecurityReport['riskyCommands'] = [];
  const detectedSecrets: SecurityReport['detectedSecrets'] = [];
  const blockedActions: SecurityReport['blockedActions'] = [];

  let sessionsScanned = 0;
  let hooksBlocked = 0;
  let sandboxViolations = 0;

  // === 1. Audit global settings ===
  const globalSettingsPath = path.join(CLAUDE_HOME, 'settings.json');
  let globalSettings: Record<string, unknown> = {};
  if (fs.existsSync(globalSettingsPath)) {
    try {
      globalSettings = JSON.parse(fs.readFileSync(globalSettingsPath, 'utf-8'));
    } catch {
      // skip
    }
  }

  if (globalSettings.skipDangerousModePermissionPrompt === true) {
    findings.push({
      severity: 'high',
      category: 'Settings',
      title: 'Dangerous mode prompt is disabled',
      description: 'skipDangerousModePermissionPrompt=true means Claude won\'t warn you before running with elevated permissions.',
      recommendation: 'Remove this setting or set to false in ~/.claude/settings.json to re-enable safety prompts.',
      source: '~/.claude/settings.json',
    });
  }

  // === 2. Find all .claude/ project configs and audit hooks ===
  const claudeDirs = new Map<string, string>(); // projectPath -> claudeDir
  if (fs.existsSync(PROJECTS_DIR)) {
    for (const dir of fs.readdirSync(PROJECTS_DIR)) {
      const sessionsDir = path.join(CLAUDE_HOME, 'sessions');
      // best-effort discovery from session metadata
      try {
        if (fs.existsSync(sessionsDir)) {
          for (const f of fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json'))) {
            try {
              const data = JSON.parse(fs.readFileSync(path.join(sessionsDir, f), 'utf-8'));
              if (data.cwd && fs.existsSync(path.join(data.cwd, '.claude'))) {
                claudeDirs.set(data.cwd, path.join(data.cwd, '.claude'));
              }
            } catch {
              // skip
            }
          }
        }
      } catch {
        // skip
      }
      // also check decoded path from history
      const historyPath = path.join(CLAUDE_HOME, 'history.jsonl');
      if (fs.existsSync(historyPath)) {
        try {
          const content = fs.readFileSync(historyPath, 'utf-8').slice(-50000);
          for (const line of content.split('\n')) {
            try {
              const e = JSON.parse(line);
              if (e.project && fs.existsSync(path.join(e.project, '.claude'))) {
                claudeDirs.set(e.project, path.join(e.project, '.claude'));
              }
            } catch {
              // skip
            }
          }
        } catch {
          // skip
        }
      }
      break; // only need to do this discovery once
    }
  }

  // Hook coverage analysis (from first project found)
  const hookCoverage = {
    blocksEnvWrites: false,
    blocksEnvEdits: false,
    hasAutoLint: false,
    hasNotification: false,
  };

  let totalProjectsWithHooks = 0;
  let projectsWithEnvProtection = 0;

  for (const [projectPath, claudeDir] of claudeDirs.entries()) {
    const settingsPath = path.join(claudeDir, 'settings.json');
    if (!fs.existsSync(settingsPath)) continue;

    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
      const hooks = settings.hooks || {};

      const preHooks = hooks.PreToolUse || [];
      const postHooks = hooks.PostToolUse || [];
      const notifHooks = hooks.Notification || [];

      let projectBlocksEnv = false;

      for (const matcher of preHooks) {
        for (const h of matcher.hooks || []) {
          const cmd = h.command || '';
          if (cmd.includes('env') && cmd.includes('exit 1')) {
            if (matcher.matcher === 'Write') hookCoverage.blocksEnvWrites = true;
            if (matcher.matcher === 'Edit') hookCoverage.blocksEnvEdits = true;
            projectBlocksEnv = true;
          }
        }
      }

      if (projectBlocksEnv) projectsWithEnvProtection++;
      if (preHooks.length > 0 || postHooks.length > 0) totalProjectsWithHooks++;

      for (const matcher of postHooks) {
        for (const h of matcher.hooks || []) {
          if ((h.command || '').includes('lint')) hookCoverage.hasAutoLint = true;
        }
      }

      if (notifHooks.length > 0) hookCoverage.hasNotification = true;

      // Check broad permission grants
      const permissions = settings.permissions || {};
      const allowList = permissions.allow || [];
      for (const perm of allowList) {
        if (perm === 'Bash(*)' || perm === 'Bash:*' || perm === '*') {
          findings.push({
            severity: 'high',
            category: 'Permissions',
            title: 'Wildcard permission granted',
            description: `Permission "${perm}" allows any command without prompting.`,
            recommendation: 'Replace with specific command allowlist (e.g. Bash(npm:*), Bash(git:*)).',
            source: settingsPath,
          });
        }
      }
    } catch {
      // skip
    }
  }

  if (claudeDirs.size > 0 && projectsWithEnvProtection === 0) {
    findings.push({
      severity: 'high',
      category: 'Hooks',
      title: 'No .env file protection',
      description: 'None of your projects have PreToolUse hooks blocking writes to .env files. Claude could accidentally overwrite credentials.',
      recommendation: 'Add a PreToolUse hook that exits with code 1 when Claude tries to Write/Edit .env files.',
      source: 'project .claude/settings.json files',
    });
  }

  if (claudeDirs.size > 0 && totalProjectsWithHooks === 0) {
    findings.push({
      severity: 'medium',
      category: 'Hooks',
      title: 'No safety hooks configured',
      description: 'Your projects have no PreToolUse/PostToolUse hooks. Hooks let you block dangerous operations and auto-run safety checks.',
      recommendation: 'Configure hooks in .claude/settings.json — see https://docs.claude.com/claude-code/hooks',
    });
  }

  // === 3. Scan recent sessions for risky bash commands and secrets ===
  // Look back 30 days
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;

  if (fs.existsSync(PROJECTS_DIR)) {
    for (const projDir of fs.readdirSync(PROJECTS_DIR)) {
      const projPath = path.join(PROJECTS_DIR, projDir);
      let pStat;
      try {
        pStat = fs.statSync(projPath);
      } catch {
        continue;
      }
      if (!pStat.isDirectory()) continue;

      for (const file of fs.readdirSync(projPath).filter((f) => f.endsWith('.jsonl'))) {
        const filePath = path.join(projPath, file);
        let fStat;
        try {
          fStat = fs.statSync(filePath);
        } catch {
          continue;
        }
        if (fStat.mtimeMs < cutoff) continue;

        sessionsScanned++;
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');
        let sessionProject = '';

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);
            const ts = msg.timestamp ? new Date(msg.timestamp).getTime() : 0;
            if (!sessionProject && msg.cwd) sessionProject = msg.cwd;
            if (ts < cutoff) continue;

            // Risky bash commands
            if (msg.type === 'assistant' && Array.isArray(msg.message?.content)) {
              for (const block of msg.message.content) {
                if (block?.type === 'tool_use' && block.name === 'Bash') {
                  const cmd = block.input?.command || '';
                  for (const { pattern, severity, description } of RISKY_BASH_PATTERNS) {
                    if (pattern.test(cmd)) {
                      riskyCommands.push({
                        command: cmd.slice(0, 200),
                        project: sessionProject,
                        timestamp: ts,
                      });
                      // Only add finding for first occurrence per command type
                      if (!findings.find((f) => f.title === description)) {
                        findings.push({
                          severity,
                          category: 'Bash',
                          title: description,
                          description: `Detected in session: "${cmd.slice(0, 100)}"`,
                          source: sessionProject,
                          evidence: cmd.slice(0, 200),
                        });
                      }
                      break;
                    }
                  }
                }
              }
            }

            // Secret detection — scan all text content
            const allText = JSON.stringify(msg).slice(0, 50000);
            for (const { pattern, type } of SECRET_PATTERNS) {
              const match = allText.match(pattern);
              if (match) {
                const preview = match[0].slice(0, 12) + '...' + match[0].slice(-4);
                detectedSecrets.push({
                  type,
                  project: sessionProject,
                  preview,
                  timestamp: ts,
                });
              }
            }

            // Blocked operations from PreToolUse hooks
            if (msg.type === 'user' && Array.isArray(msg.message?.content)) {
              for (const block of msg.message.content) {
                if (block?.type === 'tool_result' && block.is_error === true) {
                  const errText = String(block.content || '');
                  if (errText.includes('exit code 1') || errText.includes('blocked') || errText.includes('PreToolUse')) {
                    hooksBlocked++;
                  }
                  if (errText.toLowerCase().includes('sandbox')) {
                    sandboxViolations++;
                  }
                }
              }
            }
          } catch {
            // skip
          }
        }
      }
    }
  }

  // Aggregate findings
  if (riskyCommands.length > 5) {
    findings.push({
      severity: 'medium',
      category: 'Bash',
      title: `${riskyCommands.length} risky bash commands in last 30 days`,
      description: `Claude executed ${riskyCommands.length} commands matching risky patterns (force flags, destructive ops, etc.)`,
      recommendation: 'Review the bash command list below and add PreToolUse hooks for truly dangerous patterns.',
    });
  }

  if (detectedSecrets.length > 0) {
    findings.push({
      severity: 'critical',
      category: 'Secrets',
      title: `${detectedSecrets.length} potential secrets in conversations`,
      description: `Detected secret-like patterns in your session history. These are stored unencrypted in ~/.claude/projects/`,
      recommendation: 'Rotate any exposed credentials. Avoid pasting secrets into Claude — use env vars instead.',
      evidence: detectedSecrets.map((s) => `${s.type}: ${s.preview}`).slice(0, 3).join(', '),
    });
  }

  // === 4. MCP servers ===
  const mcpCachePath = path.join(CLAUDE_HOME, 'mcp-needs-auth-cache.json');
  let mcpCount = 0;
  if (fs.existsSync(mcpCachePath)) {
    try {
      const cache = JSON.parse(fs.readFileSync(mcpCachePath, 'utf-8'));
      mcpCount = Object.keys(cache).length;
      if (mcpCount > 5) {
        findings.push({
          severity: 'info',
          category: 'MCP',
          title: `${mcpCount} MCP servers configured`,
          description: `You have ${mcpCount} MCP servers connected. Each has access to data flowing through Claude.`,
          recommendation: 'Audit which MCP servers you actively use and disconnect unused ones.',
        });
      }
    } catch {
      // skip
    }
  }

  // Positive findings
  if (hookCoverage.blocksEnvWrites && hookCoverage.blocksEnvEdits) {
    findings.push({
      severity: 'info',
      category: 'Hooks',
      title: '.env file protection is active',
      description: 'PreToolUse hooks are blocking Write and Edit operations on .env files. Good!',
    });
  }

  // === 5. Compute risk score ===
  const score = findings
    .filter((f) => f.severity !== 'info')
    .reduce((sum, f) => sum + severityWeight(f.severity), 0);
  const riskScore = Math.min(100, score);
  const riskLevel = calcRiskLevel(riskScore);

  // Sort findings by severity
  const sevOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

  return NextResponse.json({
    riskScore,
    riskLevel,
    findings,
    stats: {
      sessionsScanned,
      riskyBashCommands: riskyCommands.length,
      secretsDetected: detectedSecrets.length,
      hooksBlocked,
      mcpServersConfigured: mcpCount,
      sandboxViolations,
    },
    hookCoverage,
    riskyCommands: riskyCommands.slice(0, 50),
    detectedSecrets: detectedSecrets.slice(0, 20),
    blockedActions,
  } satisfies SecurityReport);
}
