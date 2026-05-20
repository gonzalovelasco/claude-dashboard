export interface SessionSummary {
  sessionId: string;
  project: string;
  projectEncoded: string;
  name?: string;
  startedAt: number;
  lastActivity: number;
  messageCount: number;
  gitBranch?: string;
  kind?: string;
  isLive: boolean;
  status?: 'waiting_for_user' | 'thinking' | 'idle';
  contextPercent?: number;
  model?: string;
  permissionMode?: string;
  firstMessage?: string;
  summary?: string;
  isFavorite?: boolean;
}

export interface ConversationMessage {
  uuid: string;
  type: 'user' | 'assistant' | 'system';
  timestamp: string;
  content: string | AssistantContentBlock[];
  gitBranch?: string;
  isSidechain: boolean;
  isToolResult: boolean;
  parentUuid: string | null;
}

export type AssistantContentBlock =
  | { type: 'text'; text: string }
  | { type: 'thinking'; thinking: string; signature?: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; content: string; tool_use_id: string; is_error?: boolean };

export interface ToolUsageStat {
  name: string;
  count: number;
}

export interface SessionFailure {
  message: string;
  timestamp?: string;
}

export interface SessionAnalytics {
  toolUsage: ToolUsageStat[];
  failures: SessionFailure[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheCreateTokens: number;
  totalCacheReadTokens: number;
  apiCalls: number;
  estimatedCost: number;
  agentsSpawned: string[];
  skillsUsed: string[];
}

export interface SessionDetail {
  sessionId: string;
  project: string;
  gitBranch?: string;
  startedAt: string;
  version?: string;
  messages: ConversationMessage[];
  analytics: SessionAnalytics;
}

export interface LiveSessionConfig {
  prompt: string;
  cwd: string;
  model?: string;
  maxBudgetUsd?: number;
  maxTurns?: number;
  permissionMode?: string;
}

// --- Project configuration types ---

export interface WorkflowStep {
  number: number;
  text: string;
}

export interface WorkflowPhase {
  id: string;
  title: string;
  steps: WorkflowStep[];
}

export interface AgentConfig {
  slug: string;
  name: string;
  description: string;
  model?: string;
  color?: string;
  memory?: string;
  allowedTools?: string[];
  workflowPhases: WorkflowPhase[];
}

export interface SkillConfig {
  slug: string;
  name: string;
  description: string;
  argumentHint?: string;
  workflowPhases: WorkflowPhase[];
  referencedAgents: string[];
  referencedSkills: string[];
}

export interface HookConfig {
  event: string;
  matcher: string;
  command: string;
  description: string;
}

export interface OrchestrationEdge {
  sourceType: 'skill' | 'agent';
  sourceSlug: string;
  targetType: 'skill' | 'agent';
  targetSlug: string;
  relationship: 'calls' | 'orchestrates' | 'reviews';
}

export interface ProjectOverview {
  description: string;
  technologies: string[];
  packageManager?: string;
  nodeVersion?: string;
}

export interface PluginInfo {
  name: string;
  scope: string;
  version: string;
  projectPath?: string;
}

export interface TeamMessage {
  from: string;
  text: string;
  timestamp: string;
  type?: string; // parsed from text JSON: task_assignment, shutdown_request, idle_notification
  taskSubject?: string;
}

export interface TeamAgent {
  name: string;
  messageCount: number;
  lastActivity?: string;
  tasks: Array<{ subject: string; status: string }>;
}

export interface TeamInfo {
  name: string;
  description: string;
  leadSessionId?: string;
  createdAt?: number;
  members: Array<{ name: string; agentType: string; model: string }>;
  agents: TeamAgent[];
}

export interface MemoryEntry {
  name: string;
  description: string;
  type: string;
  content: string;
  source: string; // "user" or agent name
}

export interface ClaudeGlobalConfig {
  alwaysThinkingEnabled?: boolean;
  plugins: PluginInfo[];
  teams: TeamInfo[];
  mcpServers: string[];
  preferences: Record<string, unknown>;
  memories: MemoryEntry[];
}

export interface ProjectConfig {
  path: string;
  name: string;
  overview: ProjectOverview;
  globalConfig?: ClaudeGlobalConfig;
  agents: AgentConfig[];
  skills: SkillConfig[];
  hooks: HookConfig[];
  orchestrationEdges: OrchestrationEdge[];
}

export interface ProjectSummary {
  path: string;
  name: string;
  encodedPath: string;
  description: string;
  technologies: string[];
  agentCount: number;
  skillCount: number;
  hookCount: number;
}

export interface StreamEvent {
  type: string;
  event?: {
    delta?: {
      type: string;
      text?: string;
    };
  };
  subtype?: string;
  [key: string]: unknown;
}
