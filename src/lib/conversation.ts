import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { PROJECTS_DIR } from './claude-home';
import type { ConversationMessage, SessionDetail, SessionAnalytics, ToolUsageStat, SessionFailure } from './types';

const DISPLAY_TYPES = new Set(['user', 'assistant']);

interface RawMessage {
  type: string;
  message?: {
    role: string;
    content: string | unknown[];
    model?: string;
  };
  uuid?: string;
  timestamp?: string;
  isSidechain?: boolean;
  parentUuid?: string | null;
  gitBranch?: string;
  sessionId?: string;
  version?: string;
  cwd?: string;
}

function findConversationFile(sessionId: string): string | null {
  if (!fs.existsSync(PROJECTS_DIR)) return null;

  const projectDirs = fs.readdirSync(PROJECTS_DIR);
  for (const dir of projectDirs) {
    const filePath = path.join(PROJECTS_DIR, dir, `${sessionId}.jsonl`);
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }
  return null;
}

function decodeProjectPath(encoded: string): string {
  if (encoded.startsWith('-')) {
    return encoded.replace(/-/g, '/');
  }
  return encoded;
}

export async function parseConversation(sessionId: string): Promise<SessionDetail | null> {
  const filePath = findConversationFile(sessionId);
  if (!filePath) return null;

  const projectEncoded = path.basename(path.dirname(filePath));
  const project = decodeProjectPath(projectEncoded);

  const messages: ConversationMessage[] = [];
  let gitBranch: string | undefined;
  let startedAt: string | undefined;
  let version: string | undefined;

  // Analytics tracking
  const toolCounts = new Map<string, number>();
  const failures: SessionFailure[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheCreateTokens = 0;
  let totalCacheReadTokens = 0;
  let apiCalls = 0;
  const agentsSpawned = new Set<string>();
  const skillsUsed = new Set<string>();

  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;
    try {
      const raw = JSON.parse(line) as RawMessage;

      // Capture metadata from first message
      if (!startedAt && raw.timestamp) startedAt = raw.timestamp;
      if (!gitBranch && raw.gitBranch) gitBranch = raw.gitBranch;
      if (!version && raw.version) version = raw.version;

      // --- Analytics extraction (all message types) ---
      if (raw.type === 'assistant' && raw.message) {
        const content = raw.message.content;
        const msgObj = raw.message as Record<string, unknown>;

        // Token usage
        const usage = msgObj.usage as Record<string, number> | undefined;
        if (usage) {
          totalInputTokens += usage.input_tokens || 0;
          totalOutputTokens += usage.output_tokens || 0;
          totalCacheCreateTokens += usage.cache_creation_input_tokens || 0;
          totalCacheReadTokens += usage.cache_read_input_tokens || 0;
          apiCalls++;
        }

        // Tool usage + agent/skill detection
        if (Array.isArray(content)) {
          for (const block of content) {
            if (typeof block === 'object' && block !== null) {
              const b = block as Record<string, unknown>;
              if (b.type === 'tool_use' && typeof b.name === 'string') {
                toolCounts.set(b.name, (toolCounts.get(b.name) || 0) + 1);

                // Detect agent spawns
                if (b.name === 'Agent') {
                  const input = b.input as Record<string, unknown> | undefined;
                  const desc = (input?.description as string) || (input?.subagent_type as string) || '';
                  if (desc) agentsSpawned.add(desc);
                }
                // Detect skill usage
                if (b.name === 'Skill') {
                  const input = b.input as Record<string, unknown> | undefined;
                  const skill = (input?.skill as string) || '';
                  if (skill) skillsUsed.add(skill);
                }
              }
            }
          }
        }
      }

      // Failure detection from user tool_result messages
      if (raw.type === 'user' && raw.message?.content && Array.isArray(raw.message.content)) {
        for (const block of raw.message.content) {
          if (typeof block === 'object' && block !== null) {
            const b = block as Record<string, unknown>;
            if (b.type === 'tool_result' && b.is_error === true) {
              failures.push({
                message: String(b.content || '').slice(0, 150),
                timestamp: raw.timestamp,
              });
            }
          }
        }
      }

      if (!DISPLAY_TYPES.has(raw.type)) continue;
      if (!raw.message?.content) continue;
      if (!raw.uuid) continue;

      // Normalize content - detect tool results vs real user messages
      let content = raw.message.content;
      let isToolResult = false;

      if (raw.type === 'user' && Array.isArray(content)) {
        const hasText = content.some(
          (b) => typeof b === 'object' && b !== null && (b as Record<string, unknown>).type === 'text'
        );
        const hasToolResult = content.some(
          (b) => typeof b === 'object' && b !== null && (b as Record<string, unknown>).type === 'tool_result'
        );

        // If it's only tool_result blocks (no user text), mark as tool result
        isToolResult = hasToolResult && !hasText;

        const textParts: string[] = [];
        for (const block of content) {
          if (typeof block === 'object' && block !== null) {
            const b = block as Record<string, unknown>;
            if (b.type === 'text' && typeof b.text === 'string') {
              textParts.push(b.text);
            } else if (b.type === 'tool_result') {
              const resultContent = typeof b.content === 'string' ? b.content : '';
              const isError = b.is_error === true;
              const prefix = isError ? 'Error' : 'Result';
              textParts.push(`[${prefix}: ${resultContent.slice(0, 150)}${resultContent.length > 150 ? '...' : ''}]`);
            }
          }
        }
        content = textParts.join('\n') || '[Tool interaction]';
      }

      messages.push({
        uuid: raw.uuid,
        type: raw.type as 'user' | 'assistant',
        timestamp: raw.timestamp || '',
        content: raw.type === 'assistant' ? (raw.message.content as ConversationMessage['content']) : (content as string),
        gitBranch: raw.gitBranch,
        isSidechain: raw.isSidechain || false,
        isToolResult,
        parentUuid: raw.parentUuid || null,
      });
    } catch {
      // skip malformed lines
    }
  }

  // Build analytics
  const toolUsage: ToolUsageStat[] = Array.from(toolCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  const estimatedCost =
    (totalInputTokens * 15 + totalOutputTokens * 75 + totalCacheCreateTokens * 3.75 + totalCacheReadTokens * 0.3) / 1_000_000;

  const analytics: SessionAnalytics = {
    toolUsage,
    failures,
    totalInputTokens,
    totalOutputTokens,
    totalCacheCreateTokens,
    totalCacheReadTokens,
    apiCalls,
    estimatedCost: Math.round(estimatedCost * 100) / 100,
    agentsSpawned: Array.from(agentsSpawned),
    skillsUsed: Array.from(skillsUsed),
  };

  return {
    sessionId,
    project,
    gitBranch,
    startedAt: startedAt || '',
    version,
    messages,
    analytics,
  };
}
