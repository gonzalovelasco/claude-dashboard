import { spawn, ChildProcess } from 'child_process';
import { randomUUID } from 'crypto';
import type { LiveSessionConfig } from './types';

interface ManagedProcess {
  process: ChildProcess;
  sessionId: string;
  config: LiveSessionConfig;
  output: string[];
  status: 'running' | 'completed' | 'error';
  startedAt: number;
  listeners: Set<(data: string) => void>;
}

// In-memory store of live sessions
const sessions = new Map<string, ManagedProcess>();

export function spawnSession(config: LiveSessionConfig): { sessionId: string; pid: number } {
  const sessionId = randomUUID();

  const args = ['-p', config.prompt, '--output-format', 'stream-json', '--verbose', '--bare'];
  if (config.maxBudgetUsd) args.push('--max-budget-usd', String(config.maxBudgetUsd));
  if (config.maxTurns) args.push('--max-turns', String(config.maxTurns));
  if (config.permissionMode) args.push('--permission-mode', config.permissionMode);

  const child = spawn('claude', args, {
    cwd: config.cwd,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const managed: ManagedProcess = {
    process: child,
    sessionId,
    config,
    output: [],
    status: 'running',
    startedAt: Date.now(),
    listeners: new Set(),
  };

  child.stdout?.on('data', (data: Buffer) => {
    const text = data.toString();
    managed.output.push(text);
    // Keep buffer bounded
    if (managed.output.length > 10000) {
      managed.output.splice(0, 5000);
    }
    for (const listener of managed.listeners) {
      listener(text);
    }
  });

  child.stderr?.on('data', (data: Buffer) => {
    const text = `[stderr] ${data.toString()}`;
    managed.output.push(text);
    for (const listener of managed.listeners) {
      listener(text);
    }
  });

  child.on('close', (code) => {
    managed.status = code === 0 ? 'completed' : 'error';
    for (const listener of managed.listeners) {
      listener(`\n[Process exited with code ${code}]`);
    }
  });

  child.on('error', (err) => {
    managed.status = 'error';
    for (const listener of managed.listeners) {
      listener(`\n[Process error: ${err.message}]`);
    }
  });

  sessions.set(sessionId, managed);
  return { sessionId, pid: child.pid || 0 };
}

export function getSession(sessionId: string): ManagedProcess | undefined {
  return sessions.get(sessionId);
}

export function addListener(sessionId: string, listener: (data: string) => void): () => void {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  session.listeners.add(listener);

  // Send buffered output
  if (session.output.length > 0) {
    listener(session.output.join(''));
  }

  return () => {
    session.listeners.delete(listener);
  };
}

export function killSession(sessionId: string): boolean {
  const session = sessions.get(sessionId);
  if (!session || session.status !== 'running') return false;

  session.process.kill('SIGTERM');
  setTimeout(() => {
    try {
      session.process.kill('SIGKILL');
    } catch {
      // already dead
    }
  }, 5000);

  return true;
}

export function listLiveSessions(): Array<{
  sessionId: string;
  status: string;
  prompt: string;
  cwd: string;
  startedAt: number;
}> {
  return Array.from(sessions.values()).map((s) => ({
    sessionId: s.sessionId,
    status: s.status,
    prompt: s.config.prompt.slice(0, 100),
    cwd: s.config.cwd,
    startedAt: s.startedAt,
  }));
}
