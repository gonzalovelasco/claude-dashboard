import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { exec } from 'child_process';
import { HISTORY_PATH, SESSIONS_DIR, PROJECTS_DIR, FAVORITES_PATH } from './claude-home';
import type { SessionSummary } from './types';

interface HistoryEntry {
  display: string;
  timestamp: number;
  project: string;
  sessionId: string;
}

interface SessionMetadata {
  pid: number;
  sessionId: string;
  cwd: string;
  startedAt: number;
  kind?: string;
  name?: string;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function decodeProjectPath(encoded: string): string {
  // Encoded paths start with - and use - instead of /
  // e.g. -Users-name-projects-myapp -> /Users/name/projects/myapp
  if (encoded.startsWith('-')) {
    return encoded.replace(/-/g, '/');
  }
  return encoded;
}

async function readSessionMetadata(): Promise<Map<string, SessionMetadata>> {
  const map = new Map<string, SessionMetadata>();
  try {
    const files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, file), 'utf-8')) as SessionMetadata;
        map.set(data.sessionId, data);
      } catch {
        // skip corrupt files
      }
    }
  } catch {
    // sessions dir might not exist
  }
  return map;
}

async function readHistory(): Promise<Map<string, { entries: HistoryEntry[]; firstMessage?: string }>> {
  const sessions = new Map<string, { entries: HistoryEntry[]; firstMessage?: string }>();

  if (!fs.existsSync(HISTORY_PATH)) return sessions;

  const rl = readline.createInterface({
    input: fs.createReadStream(HISTORY_PATH),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line) as HistoryEntry;
      if (!entry.sessionId) continue;

      let session = sessions.get(entry.sessionId);
      if (!session) {
        session = { entries: [], firstMessage: undefined };
        sessions.set(entry.sessionId, session);
      }
      session.entries.push(entry);
      // Capture first non-command message as preview
      if (!session.firstMessage && entry.display && !entry.display.startsWith('/')) {
        session.firstMessage = entry.display.slice(0, 120);
      }
    } catch {
      // skip malformed lines
    }
  }

  return sessions;
}

/**
 * Read the last N lines of a file efficiently by reading only the tail bytes.
 */
function readLastLines(filePath: string, count: number): string[] {
  try {
    const stat = fs.statSync(filePath);
    const CHUNK = 65536; // 64KB — enough for ~30 JSONL lines
    const readSize = Math.min(CHUNK, stat.size);

    if (readSize === 0) return [];

    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(readSize);
    fs.readSync(fd, buffer, 0, readSize, stat.size - readSize);
    fs.closeSync(fd);

    const lines = buffer.toString('utf-8').split('\n').filter((l) => l.trim());
    return lines.slice(-count);
  } catch {
    return [];
  }
}

/**
 * Read the first N bytes of a file to extract early messages.
 */
function readFirstLines(filePath: string, count: number): string[] {
  try {
    const stat = fs.statSync(filePath);
    const CHUNK = 16384; // 16KB — enough for first ~10 lines
    const readSize = Math.min(CHUNK, stat.size);
    if (readSize === 0) return [];

    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(readSize);
    fs.readSync(fd, buffer, 0, readSize, 0);
    fs.closeSync(fd);

    const lines = buffer.toString('utf-8').split('\n').filter((l) => l.trim());
    return lines.slice(0, count);
  } catch {
    return [];
  }
}

/**
 * Extract a session summary from the conversation file:
 * - The first real user text message (the initial prompt)
 */
function extractSessionSummary(filePath: string): string | undefined {
  const firstLines = readFirstLines(filePath, 20);

  for (const line of firstLines) {
    try {
      const msg = JSON.parse(line) as Record<string, unknown>;

      // Find first user message with actual user-typed text
      if (msg.type !== 'user') continue;
      // Skip tool result messages (userType external = real user, but tool_result = automated)
      if (msg.toolUseResult || msg.sourceToolAssistantUUID) continue;

      const message = msg.message as Record<string, unknown> | undefined;
      if (!message?.content) continue;

      const content = message.content;

      // String content — direct user text
      if (typeof content === 'string' && content.trim()) {
        const cleaned = content.trim();
        // Skip commands, XML tags, system messages, plugin paths
        if (cleaned.startsWith('/init') || cleaned.startsWith('<') || cleaned.startsWith('Base directory')) continue;
        return cleaned.slice(0, 200);
      }

      // Array content — look for text blocks (skip if only tool_result blocks)
      if (Array.isArray(content)) {
        const textBlocks = content.filter(
          (b) => typeof b === 'object' && b !== null && (b as Record<string, unknown>).type === 'text'
        );
        // Skip messages with no text blocks (pure tool results)
        if (textBlocks.length === 0) continue;

        for (const block of textBlocks) {
          const b = block as Record<string, unknown>;
          const text = (b.text as string).trim();
          if (text && !text.startsWith('<') && !text.startsWith('/init') && !text.startsWith('Base directory') && text.length > 5) {
            return text.slice(0, 200);
          }
        }
      }
    } catch {
      continue;
    }
  }

  return undefined;
}

function getMaxTokens(model: string): number {
  if (model.includes('opus')) return 1_000_000;
  if (model.includes('sonnet')) return 200_000;
  if (model.includes('haiku')) return 200_000;
  return 200_000;
}

function getShortModelName(model: string): string {
  if (model.includes('opus')) return 'opus';
  if (model.includes('sonnet')) return 'sonnet';
  if (model.includes('haiku')) return 'haiku';
  return model;
}

interface LiveSessionMeta {
  status: 'waiting_for_user' | 'thinking' | 'idle';
  contextPercent?: number;
  model?: string;
  permissionMode?: string;
}

/**
 * Extract all live session metadata from the tail of a conversation file:
 * - Status (waiting_for_user / thinking / idle)
 * - Context window % (from last assistant message usage)
 * - Model name
 * - Permission mode (plan / acceptEdits)
 */
function extractLiveSessionMeta(filePath: string): LiveSessionMeta {
  const lastLines = readLastLines(filePath, 30);
  if (lastLines.length === 0) return { status: 'idle' };

  let status: 'waiting_for_user' | 'thinking' | 'idle' = 'idle';
  let contextPercent: number | undefined;
  let model: string | undefined;
  let permissionMode: string | undefined;
  let foundStatus = false;
  let foundUsage = false;
  let foundPermission = false;

  // Walk backwards through the last lines
  for (let i = lastLines.length - 1; i >= 0; i--) {
    if (foundStatus && foundUsage && foundPermission) break;

    try {
      const msg = JSON.parse(lastLines[i]) as Record<string, unknown>;

      // Detect status from last user/assistant message
      if (!foundStatus) {
        if (msg.type === 'system' && msg.subtype === 'turn_duration') {
          status = 'waiting_for_user';
          foundStatus = true;
        } else if (msg.type === 'assistant') {
          status = 'waiting_for_user';
          foundStatus = true;
        } else if (msg.type === 'user') {
          status = 'thinking';
          foundStatus = true;
        }
      }

      // Extract usage from last assistant message
      if (!foundUsage && msg.type === 'assistant') {
        const message = msg.message as Record<string, unknown> | undefined;
        const usage = message?.usage as Record<string, number> | undefined;
        if (usage) {
          const contextTokens =
            (usage.input_tokens || 0) +
            (usage.cache_creation_input_tokens || 0) +
            (usage.cache_read_input_tokens || 0);

          const msgModel = (message?.model as string) || '';
          model = getShortModelName(msgModel);
          const maxTokens = getMaxTokens(msgModel);
          contextPercent = Math.min(100, Math.round((contextTokens / maxTokens) * 100));
          foundUsage = true;
        }
      }

      // Extract permission mode
      if (!foundPermission && msg.type === 'permission-mode') {
        permissionMode = msg.permissionMode as string;
        foundPermission = true;
      }
    } catch {
      continue;
    }
  }

  return { status, contextPercent, model, permissionMode };
}

function getConversationFiles(): Map<string, { projectEncoded: string; filePath: string }> {
  const map = new Map<string, { projectEncoded: string; filePath: string }>();

  if (!fs.existsSync(PROJECTS_DIR)) return map;

  const projectDirs = fs.readdirSync(PROJECTS_DIR);
  for (const dir of projectDirs) {
    const projectPath = path.join(PROJECTS_DIR, dir);
    try {
      const stat = fs.statSync(projectPath);
      if (!stat.isDirectory()) continue;

      const files = fs.readdirSync(projectPath).filter((f) => f.endsWith('.jsonl'));
      for (const file of files) {
        const sessionId = file.replace('.jsonl', '');
        map.set(sessionId, { projectEncoded: dir, filePath: path.join(projectPath, file) });
      }
    } catch {
      // skip inaccessible dirs
    }
  }

  return map;
}

export async function listSessions(options?: {
  search?: string;
  project?: string;
  filter?: 'live' | 'all' | 'favorites';
  liveOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<{ sessions: SessionSummary[]; total: number }> {
  const [history, metadata, conversationFiles] = await Promise.all([
    readHistory(),
    readSessionMetadata(),
    Promise.resolve(getConversationFiles()),
  ]);

  const favorites = readFavorites();

  // Build session summaries from all known session IDs
  const allSessionIds = new Set([...history.keys(), ...conversationFiles.keys()]);
  let sessions: SessionSummary[] = [];

  for (const sessionId of allSessionIds) {
    const historyData = history.get(sessionId);
    const meta = metadata.get(sessionId);
    const convFile = conversationFiles.get(sessionId);

    const entries = historyData?.entries || [];
    const timestamps = entries.map((e) => e.timestamp);
    const startedAt = meta?.startedAt || (timestamps.length > 0 ? Math.min(...timestamps) : 0);
    const lastActivity = timestamps.length > 0 ? Math.max(...timestamps) : startedAt;

    // Determine project from various sources
    const project = entries[0]?.project || meta?.cwd || (convFile ? decodeProjectPath(convFile.projectEncoded) : 'Unknown');
    const projectEncoded = convFile?.projectEncoded || '';

    const isLive = meta ? isProcessAlive(meta.pid) : false;

    // Extract rich metadata for live sessions
    let status: 'waiting_for_user' | 'thinking' | 'idle' | undefined;
    let contextPercent: number | undefined;
    let sessionModel: string | undefined;
    let permissionMode: string | undefined;

    if (isLive && convFile) {
      const liveMeta = extractLiveSessionMeta(convFile.filePath);
      status = liveMeta.status;
      contextPercent = liveMeta.contextPercent;
      sessionModel = liveMeta.model;
      permissionMode = liveMeta.permissionMode;
    }

    // Extract summary from conversation file (first user prompt)
    const summary = convFile ? extractSessionSummary(convFile.filePath) : undefined;

    sessions.push({
      sessionId,
      project,
      projectEncoded,
      name: meta?.name,
      startedAt,
      lastActivity,
      messageCount: entries.length,
      gitBranch: undefined,
      kind: meta?.kind,
      isLive,
      status,
      contextPercent,
      model: sessionModel,
      permissionMode,
      firstMessage: historyData?.firstMessage,
      summary: summary || historyData?.firstMessage,
      isFavorite: favorites.has(sessionId),
    });
  }

  // Apply filters
  const filter = options?.filter || (options?.liveOnly ? 'live' : undefined);
  if (filter === 'live') {
    sessions = sessions.filter((s) => s.isLive);
  } else if (filter === 'favorites') {
    sessions = sessions.filter((s) => s.isFavorite);
  }

  if (options?.search) {
    const search = options.search.toLowerCase();
    sessions = sessions.filter(
      (s) =>
        s.name?.toLowerCase().includes(search) ||
        s.summary?.toLowerCase().includes(search) ||
        s.firstMessage?.toLowerCase().includes(search) ||
        s.project.toLowerCase().includes(search) ||
        s.sessionId.toLowerCase().includes(search)
    );
  }

  if (options?.project) {
    const proj = options.project.toLowerCase();
    sessions = sessions.filter((s) => s.project.toLowerCase().includes(proj));
  }

  // Sort by last activity descending
  sessions.sort((a, b) => b.lastActivity - a.lastActivity);

  const total = sessions.length;
  const offset = options?.offset || 0;
  const limit = options?.limit || 50;

  return {
    sessions: sessions.slice(offset, offset + limit),
    total,
  };
}

export function getUniqueProjects(): string[] {
  if (!fs.existsSync(PROJECTS_DIR)) return [];

  return fs
    .readdirSync(PROJECTS_DIR)
    .filter((d) => {
      try {
        return fs.statSync(path.join(PROJECTS_DIR, d)).isDirectory();
      } catch {
        return false;
      }
    })
    .map(decodeProjectPath);
}

/**
 * Rename a session by appending a custom-title entry to its JSONL file
 * and updating the session metadata file if it exists.
 */
export function renameSession(sessionId: string, newName: string): boolean {
  const convFiles = getConversationFiles();
  const convFile = convFiles.get(sessionId);

  if (convFile) {
    const entry = JSON.stringify({ type: 'custom-title', customTitle: newName, sessionId });
    fs.appendFileSync(convFile.filePath, entry + '\n');
  }

  // Also update session metadata file if it exists
  try {
    const metaFiles = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.json'));
    for (const file of metaFiles) {
      const metaPath = path.join(SESSIONS_DIR, file);
      const data = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      if (data.sessionId === sessionId) {
        data.name = newName;
        fs.writeFileSync(metaPath, JSON.stringify(data));
        break;
      }
    }
  } catch {
    // metadata update is best-effort
  }

  return !!convFile;
}

/**
 * Get the working directory for a session.
 */
function getSessionCwd(sessionId: string): string | null {
  // Check session metadata files first
  try {
    const metaFiles = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.json'));
    for (const file of metaFiles) {
      const data = JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, file), 'utf-8'));
      if (data.sessionId === sessionId && data.cwd) {
        return data.cwd;
      }
    }
  } catch {
    // fall through
  }

  // Fallback: read first line of conversation file for cwd
  const convFiles = getConversationFiles();
  const convFile = convFiles.get(sessionId);
  if (convFile) {
    const firstLines = readFirstLines(convFile.filePath, 5);
    for (const line of firstLines) {
      try {
        const msg = JSON.parse(line);
        if (msg.cwd) return msg.cwd;
      } catch {
        continue;
      }
    }
  }

  return null;
}

/**
 * Open a session in a new terminal window. Supports macOS, Linux, and Windows.
 */
export function openSessionInTerminal(sessionId: string): Promise<boolean> {
  return new Promise((resolve) => {
    const cwd = getSessionCwd(sessionId);
    const cdPart = cwd ? `cd ${JSON.stringify(cwd)} && ` : '';
    const command = `${cdPart}claude --resume ${sessionId}`;
    const platform = process.platform;

    let shellCommand: string;

    if (platform === 'darwin') {
      const script = `tell application "Terminal"
  activate
  do script "${command.replace(/"/g, '\\"')}"
end tell`;
      shellCommand = `osascript -e '${script.replace(/'/g, "'\\''")}'`;
    } else if (platform === 'win32') {
      shellCommand = `start cmd /k "${command}"`;
    } else {
      // Linux: try common terminal emulators
      shellCommand = `x-terminal-emulator -e bash -c '${command}; exec bash' 2>/dev/null || gnome-terminal -- bash -c '${command}; exec bash' 2>/dev/null || xterm -e '${command}' 2>/dev/null`;
    }

    exec(shellCommand, (error) => {
      resolve(!error);
    });
  });
}

// --- Favorites ---

function readFavorites(): Set<string> {
  try {
    if (fs.existsSync(FAVORITES_PATH)) {
      const data = JSON.parse(fs.readFileSync(FAVORITES_PATH, 'utf-8'));
      return new Set(data.favorites || []);
    }
  } catch {
    // skip
  }
  return new Set();
}

function writeFavorites(favorites: Set<string>): void {
  fs.writeFileSync(FAVORITES_PATH, JSON.stringify({ favorites: Array.from(favorites) }));
}

export function toggleFavorite(sessionId: string): boolean {
  const favorites = readFavorites();
  if (favorites.has(sessionId)) {
    favorites.delete(sessionId);
  } else {
    favorites.add(sessionId);
  }
  writeFavorites(favorites);
  return favorites.has(sessionId);
}
