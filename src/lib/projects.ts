import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { PROJECTS_DIR, CLAUDE_HOME } from './claude-home';
import type {
  AgentConfig,
  SkillConfig,
  HookConfig,
  WorkflowPhase,
  OrchestrationEdge,
  ProjectConfig,
  ProjectSummary,
  ProjectOverview,
  ClaudeGlobalConfig,
  PluginInfo,
  TeamInfo,
  TeamAgent,
  MemoryEntry,
} from './types';

function decodeProjectPath(encoded: string): string {
  if (encoded.startsWith('-')) {
    return encoded.replace(/-/g, '/');
  }
  return encoded;
}

// --- Workflow parsing ---

function parseWorkflowPhases(markdown: string): WorkflowPhase[] {
  const phases: WorkflowPhase[] = [];
  const lines = markdown.split('\n');

  let currentPhase: WorkflowPhase | null = null;
  let stepNum = 0;

  for (const line of lines) {
    // Detect phase headers: ## Phase 1: Title, ## Step 1: Title, ## 1. Title
    const phaseMatch = line.match(/^##\s+(?:Phase|Step)?\s*(\d+[a-z]?(?:\.\d+)?)[:\s—-]+(.+)$/i);
    if (phaseMatch) {
      if (currentPhase) phases.push(currentPhase);
      stepNum = 0;
      currentPhase = {
        id: `phase-${phaseMatch[1]}`,
        title: phaseMatch[2].trim(),
        steps: [],
      };
      continue;
    }

    // Also detect simpler headers as phases: ## Title (without phase number)
    const simpleHeader = line.match(/^##\s+(?!#)(.+)$/);
    if (simpleHeader && !phaseMatch && !line.startsWith('## ')) {
      // skip — already handled above
    }

    // Detect numbered steps within a phase
    if (currentPhase) {
      const stepMatch = line.match(/^(\d+)\.\s+(.+)$/);
      if (stepMatch) {
        stepNum++;
        currentPhase.steps.push({
          number: stepNum,
          text: stepMatch[2].trim().slice(0, 200),
        });
      }
    }
  }

  if (currentPhase) phases.push(currentPhase);
  return phases;
}

// --- Agent reference extraction ---

function extractAgentReferences(markdown: string): string[] {
  const refs = new Set<string>();
  // Patterns: launch `code-review-critic` agent, Launch the `hipaa-review` agent
  const pattern = /[Ll]aunch\s+(?:the\s+)?`([^`]+)`\s+agent/g;
  let match;
  while ((match = pattern.exec(markdown)) !== null) {
    refs.add(match[1]);
  }
  // Also: subagent_type="code-review-critic" or subagent_type: code-review-critic
  const subagentPattern = /subagent_type[=:]\s*"?([a-z][a-z0-9-]+)"?/g;
  while ((match = subagentPattern.exec(markdown)) !== null) {
    refs.add(match[1]);
  }
  return Array.from(refs);
}

function extractSkillReferences(markdown: string): string[] {
  const refs = new Set<string>();
  // Pattern: /skill-name
  const pattern = /\/([a-z][a-z0-9-]+)/g;
  let match;
  while ((match = pattern.exec(markdown)) !== null) {
    // Filter out common non-skill paths
    const val = match[1];
    if (!['api', 'src', 'lib', 'app', 'http', 'https', 'usr', 'bin', 'tmp', 'dev', 'etc'].includes(val)) {
      refs.add(val);
    }
  }
  return Array.from(refs);
}

// --- File parsers ---

function parseAgentFile(filePath: string): AgentConfig | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const { data, content } = matter(raw);

    return {
      slug: path.basename(filePath, '.md'),
      name: data.name || path.basename(filePath, '.md'),
      description: (data.description || '').slice(0, 300),
      model: data.model,
      color: data.color,
      memory: data.memory?.type || data.memory,
      allowedTools: data.allowedTools,
      workflowPhases: parseWorkflowPhases(content),
    };
  } catch {
    return null;
  }
}

function parseSkillDirectory(dirPath: string): SkillConfig | null {
  const skillFile = path.join(dirPath, 'SKILL.md');
  if (!fs.existsSync(skillFile)) return null;

  try {
    const raw = fs.readFileSync(skillFile, 'utf-8');
    const { data, content } = matter(raw);

    return {
      slug: path.basename(dirPath),
      name: data.name || path.basename(dirPath),
      description: (data.description || '').slice(0, 300),
      argumentHint: data['argument-hint'],
      workflowPhases: parseWorkflowPhases(content),
      referencedAgents: extractAgentReferences(content),
      referencedSkills: extractSkillReferences(content),
    };
  } catch {
    return null;
  }
}

function parseHooks(settingsPath: string): HookConfig[] {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const hooks: HookConfig[] = [];
    const hooksObj = raw.hooks || {};

    for (const [event, matchers] of Object.entries(hooksObj)) {
      if (!Array.isArray(matchers)) continue;
      for (const matcherObj of matchers) {
        const m = matcherObj as { matcher?: string; hooks?: Array<{ type: string; command: string }> };
        const matcher = m.matcher || '*';
        if (!Array.isArray(m.hooks)) continue;
        for (const hook of m.hooks) {
          if (hook.type === 'command' && hook.command) {
            // Generate human-readable description
            const cmd = hook.command;
            let description = cmd.slice(0, 80);
            if (cmd.includes('exit 1')) description = `Block: ${matcher} operations`;
            else if (cmd.includes('lint')) description = `Auto-lint on ${matcher}`;
            else if (cmd.includes('prettier') || cmd.includes('format')) description = `Auto-format on ${matcher}`;

            hooks.push({ event, matcher, command: cmd, description });
          }
        }
      }
    }

    return hooks;
  } catch {
    return [];
  }
}

// --- Orchestration edge extraction ---

function extractOrchestrationEdges(skills: SkillConfig[], agents: AgentConfig[]): OrchestrationEdge[] {
  const edges: OrchestrationEdge[] = [];
  const agentSlugs = new Set(agents.map((a) => a.slug));

  for (const skill of skills) {
    // Skill → Agent relationships
    for (const agentRef of skill.referencedAgents) {
      const matchingSlug = agentSlugs.has(agentRef) ? agentRef : undefined;
      if (matchingSlug) {
        edges.push({
          sourceType: 'skill',
          sourceSlug: skill.slug,
          targetType: 'agent',
          targetSlug: matchingSlug,
          relationship: agentRef.includes('review') || agentRef.includes('critic') ? 'reviews' : 'calls',
        });
      }
    }

    // Skill → Skill relationships
    for (const skillRef of skill.referencedSkills) {
      const matchingSkill = skills.find((s) => s.slug === skillRef);
      if (matchingSkill && matchingSkill.slug !== skill.slug) {
        edges.push({
          sourceType: 'skill',
          sourceSlug: skill.slug,
          targetType: 'skill',
          targetSlug: matchingSkill.slug,
          relationship: 'orchestrates',
        });
      }
    }
  }

  return edges;
}

// --- Project overview extraction ---

const KNOWN_TECH: Record<string, string> = {
  react: 'React',
  'react-dom': 'React',
  next: 'Next.js',
  vue: 'Vue',
  nuxt: 'Nuxt',
  svelte: 'Svelte',
  angular: 'Angular',
  express: 'Express',
  fastify: 'Fastify',
  typescript: 'TypeScript',
  tailwindcss: 'Tailwind CSS',
  prisma: 'Prisma',
  '@aws-sdk/client-cognito-identity-provider': 'AWS Cognito',
  '@aws-sdk/client-dynamodb': 'DynamoDB',
  '@aws-sdk/client-s3': 'AWS S3',
  stripe: 'Stripe',
  '@sentry/nextjs': 'Sentry',
  '@sentry/node': 'Sentry',
  mobx: 'MobX',
  'mobx-state-tree': 'MobX-State-Tree',
  graphql: 'GraphQL',
  '@nrwl/workspace': 'Nx',
  nx: 'Nx',
  cypress: 'Cypress',
  jest: 'Jest',
  openai: 'OpenAI',
  '@anthropic-ai/sdk': 'Anthropic SDK',
  python: 'Python',
};

function extractProjectOverview(projectPath: string): ProjectOverview {
  let description = '';
  const technologies = new Set<string>();
  let packageManager: string | undefined;
  let nodeVersion: string | undefined;

  // 1. Extract description from CLAUDE.md (## Overview section)
  const claudeMd = path.join(projectPath, 'CLAUDE.md');
  if (fs.existsSync(claudeMd)) {
    try {
      const content = fs.readFileSync(claudeMd, 'utf-8');
      const overviewMatch = content.match(/## Overview\s*\n([\s\S]*?)(?=\n## |\n# |$)/);
      if (overviewMatch) {
        // Get first paragraph (non-empty lines before a blank line or code block)
        const lines = overviewMatch[1].split('\n');
        const descLines: string[] = [];
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed && descLines.length > 0) break;
          if (trimmed.startsWith('```')) break;
          if (trimmed) descLines.push(trimmed);
        }
        description = descLines.join(' ').replace(/\*\*/g, '').slice(0, 300);
      }
    } catch {
      // skip
    }
  }

  // 2. Fallback: README.md first paragraph
  if (!description) {
    const readmeMd = path.join(projectPath, 'README.md');
    if (fs.existsSync(readmeMd)) {
      try {
        const content = fs.readFileSync(readmeMd, 'utf-8').slice(0, 2000);
        // Skip HTML tags and badges, find first text paragraph
        const lines = content.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('<') || trimmed.startsWith('[') || trimmed.startsWith('!')) continue;
          description = trimmed.replace(/\*\*/g, '').slice(0, 300);
          break;
        }
      } catch {
        // skip
      }
    }
  }

  // 3. Extract technologies from package.json
  const pkgJson = path.join(projectPath, 'package.json');
  if (fs.existsSync(pkgJson)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJson, 'utf-8'));
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

      for (const dep of Object.keys(allDeps)) {
        const tech = KNOWN_TECH[dep];
        if (tech) technologies.add(tech);
      }

      // Detect package manager
      if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) packageManager = 'pnpm';
      else if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) packageManager = 'yarn';
      else if (fs.existsSync(path.join(projectPath, 'package-lock.json'))) packageManager = 'npm';
      else if (fs.existsSync(path.join(projectPath, 'bun.lockb'))) packageManager = 'bun';
    } catch {
      // skip
    }
  }

  // 4. Check for Python projects
  if (fs.existsSync(path.join(projectPath, 'pyproject.toml')) || fs.existsSync(path.join(projectPath, 'setup.py'))) {
    technologies.add('Python');
  }

  // 5. Node version from .nvmrc
  const nvmrc = path.join(projectPath, '.nvmrc');
  if (fs.existsSync(nvmrc)) {
    try {
      nodeVersion = fs.readFileSync(nvmrc, 'utf-8').trim();
    } catch {
      // skip
    }
  }

  return {
    description: description || `Project at ${path.basename(projectPath)}`,
    technologies: Array.from(technologies).sort(),
    packageManager,
    nodeVersion,
  };
}

// --- Global Claude config ---

export function getGlobalConfig(): ClaudeGlobalConfig {
  const plugins: PluginInfo[] = [];
  const teams: TeamInfo[] = [];
  const mcpServers: string[] = [];
  let alwaysThinkingEnabled: boolean | undefined;
  let preferences: Record<string, unknown> = {};

  // 1. Global settings
  const globalSettingsPath = path.join(CLAUDE_HOME, 'settings.json');
  if (fs.existsSync(globalSettingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(globalSettingsPath, 'utf-8'));
      alwaysThinkingEnabled = settings.alwaysThinkingEnabled;
      preferences = settings.preferences || {};

      // Enabled plugins from global settings
      const enabledPlugins = settings.enabledPlugins || {};
      for (const key of Object.keys(enabledPlugins)) {
        if (enabledPlugins[key]) {
          plugins.push({ name: key.split('@')[0], scope: 'global', version: '' });
        }
      }
    } catch {
      // skip
    }
  }

  // 2. Installed plugins
  const installedPath = path.join(CLAUDE_HOME, 'plugins', 'installed_plugins.json');
  if (fs.existsSync(installedPath)) {
    try {
      const installed = JSON.parse(fs.readFileSync(installedPath, 'utf-8'));
      const pluginMap = installed.plugins || {};
      for (const [key, installs] of Object.entries(pluginMap)) {
        if (!Array.isArray(installs)) continue;
        for (const inst of installs) {
          const i = inst as Record<string, string>;
          const name = key.split('@')[0];
          // Avoid duplicates with global
          if (!plugins.find((p) => p.name === name && p.scope === i.scope)) {
            plugins.push({
              name,
              scope: i.scope || 'unknown',
              version: i.version || '',
              projectPath: i.projectPath,
            });
          }
        }
      }
    } catch {
      // skip
    }
  }

  // 3. Teams (with inbox/subagent data)
  const teamsDir = path.join(CLAUDE_HOME, 'teams');
  if (fs.existsSync(teamsDir)) {
    try {
      for (const dir of fs.readdirSync(teamsDir)) {
        const configPath = path.join(teamsDir, dir, 'config.json');
        if (!fs.existsSync(configPath)) continue;
        try {
          const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

          // Parse inbox files to discover all agents and their tasks
          const agents: TeamAgent[] = [];
          const inboxDir = path.join(teamsDir, dir, 'inboxes');
          if (fs.existsSync(inboxDir)) {
            for (const inboxFile of fs.readdirSync(inboxDir).filter((f) => f.endsWith('.json'))) {
              const agentName = inboxFile.replace('.json', '');
              try {
                const messages = JSON.parse(fs.readFileSync(path.join(inboxDir, inboxFile), 'utf-8'));
                if (!Array.isArray(messages)) continue;

                const tasks: Array<{ subject: string; status: string }> = [];
                let lastActivity: string | undefined;

                for (const msg of messages) {
                  if (msg.timestamp) lastActivity = msg.timestamp;
                  // Parse JSON text messages for task info
                  try {
                    const parsed = JSON.parse(msg.text);
                    if (parsed.type === 'task_assignment') {
                      tasks.push({ subject: parsed.subject || `Task #${parsed.taskId}`, status: 'assigned' });
                    }
                  } catch {
                    // Plain text message — check if it's a task completion
                    if (typeof msg.text === 'string' && msg.text.startsWith('Task #') && msg.text.includes('complete')) {
                      const taskMatch = msg.text.match(/Task #(\d+)/);
                      if (taskMatch) {
                        const existing = tasks.find((t) => t.subject.includes(`#${taskMatch[1]}`));
                        if (existing) existing.status = 'completed';
                      }
                    }
                  }
                }

                agents.push({
                  name: agentName,
                  messageCount: messages.length,
                  lastActivity,
                  tasks,
                });
              } catch {
                // skip malformed inbox
              }
            }
          }

          teams.push({
            name: config.name || dir,
            description: config.description || '',
            leadSessionId: config.leadSessionId,
            createdAt: config.createdAt,
            members: (config.members || []).map((m: Record<string, string>) => ({
              name: m.name || '',
              agentType: m.agentType || '',
              model: m.model || '',
            })),
            agents,
          });
        } catch {
          // skip
        }
      }
    } catch {
      // skip
    }
  }

  // 4. MCP servers from auth cache (tells us which are configured)
  const mcpCachePath = path.join(CLAUDE_HOME, 'mcp-needs-auth-cache.json');
  if (fs.existsSync(mcpCachePath)) {
    try {
      const cache = JSON.parse(fs.readFileSync(mcpCachePath, 'utf-8'));
      for (const key of Object.keys(cache)) {
        mcpServers.push(key.replace('claude.ai ', ''));
      }
    } catch {
      // skip
    }
  }

  // 5. Memories (user + agent)
  const memories: MemoryEntry[] = [];

  // User memories from all project memory directories
  const projectDirs = fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : [];
  for (const dir of projectDirs) {
    const memDir = path.join(PROJECTS_DIR, dir, 'memory');
    if (!fs.existsSync(memDir)) continue;
    try {
      for (const file of fs.readdirSync(memDir).filter((f) => f.endsWith('.md') && f !== 'MEMORY.md')) {
        try {
          const raw = fs.readFileSync(path.join(memDir, file), 'utf-8');
          const { data, content } = matter(raw);
          memories.push({
            name: data.name || file.replace('.md', ''),
            description: data.description || '',
            type: data.type || 'unknown',
            content: content.trim().slice(0, 500),
            source: 'user',
          });
        } catch {
          // skip
        }
      }
    } catch {
      // skip
    }
  }

  return { alwaysThinkingEnabled, plugins, teams, mcpServers, preferences, memories };
}

// --- Project discovery ---

function findClaudeDir(projectPath: string): string | null {
  const claudeDir = path.join(projectPath, '.claude');
  if (fs.existsSync(claudeDir) && fs.statSync(claudeDir).isDirectory()) {
    return claudeDir;
  }
  return null;
}

function parseProject(projectPath: string): ProjectConfig | null {
  const claudeDir = findClaudeDir(projectPath);
  if (!claudeDir) return null;

  const agents: AgentConfig[] = [];
  const skills: SkillConfig[] = [];

  // Parse agents
  const agentsDir = path.join(claudeDir, 'agents');
  if (fs.existsSync(agentsDir)) {
    for (const file of fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'))) {
      const agent = parseAgentFile(path.join(agentsDir, file));
      if (agent) agents.push(agent);
    }
  }

  // Parse skills
  const skillsDir = path.join(claudeDir, 'skills');
  if (fs.existsSync(skillsDir)) {
    for (const dir of fs.readdirSync(skillsDir)) {
      const skillPath = path.join(skillsDir, dir);
      if (fs.statSync(skillPath).isDirectory()) {
        const skill = parseSkillDirectory(skillPath);
        if (skill) skills.push(skill);
      }
    }
  }

  // Parse hooks
  const hooks = parseHooks(path.join(claudeDir, 'settings.json'));

  // Extract relationships
  const orchestrationEdges = extractOrchestrationEdges(skills, agents);

  const overview = extractProjectOverview(projectPath);

  const globalConfig = getGlobalConfig();

  // Read agent memories from this project
  const agentMemDir = path.join(claudeDir, 'agent-memory');
  if (fs.existsSync(agentMemDir)) {
    for (const agentDir of fs.readdirSync(agentMemDir)) {
      const agentMemPath = path.join(agentMemDir, agentDir);
      try {
        if (!fs.statSync(agentMemPath).isDirectory()) continue;
        for (const file of fs.readdirSync(agentMemPath).filter((f) => f.endsWith('.md') && f !== 'MEMORY.md')) {
          try {
            const raw = fs.readFileSync(path.join(agentMemPath, file), 'utf-8');
            const { data, content } = matter(raw);
            globalConfig.memories.push({
              name: data.name || file.replace('.md', ''),
              description: data.description || '',
              type: data.type || 'unknown',
              content: content.trim().slice(0, 500),
              source: agentDir,
            });
          } catch {
            // skip
          }
        }
      } catch {
        // skip
      }
    }
  }

  return {
    path: projectPath,
    name: path.basename(projectPath),
    overview,
    globalConfig,
    agents,
    skills,
    hooks,
    orchestrationEdges,
  };
}

/**
 * Try to resolve an encoded project directory name back to a real path.
 * Since the encoding is ambiguous (- could be / or literal -), we try the
 * encoded directory's own files to find a session with a `cwd` field.
 * As a fallback, scan common development directories for .claude/ folders.
 */
function resolveProjectPaths(): string[] {
  const paths = new Set<string>();

  // Strategy 1: Read session files which contain real `cwd` paths
  const sessionsDir = path.join(path.dirname(PROJECTS_DIR), 'sessions');
  if (fs.existsSync(sessionsDir)) {
    for (const file of fs.readdirSync(sessionsDir).filter((f) => f.endsWith('.json'))) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(sessionsDir, file), 'utf-8'));
        if (data.cwd && fs.existsSync(path.join(data.cwd, '.claude'))) {
          paths.add(data.cwd);
        }
      } catch {
        // skip
      }
    }
  }

  // Strategy 2: Read history.jsonl for project paths
  const historyPath = path.join(path.dirname(PROJECTS_DIR), 'history.jsonl');
  if (fs.existsSync(historyPath)) {
    try {
      const content = fs.readFileSync(historyPath, 'utf-8');
      const lines = content.split('\n').slice(-200); // last 200 lines
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const entry = JSON.parse(line);
          if (entry.project && fs.existsSync(path.join(entry.project, '.claude'))) {
            paths.add(entry.project);
          }
        } catch {
          // skip
        }
      }
    } catch {
      // skip
    }
  }

  // Strategy 3: Scan configurable directories for .claude dirs (max 2 levels deep)
  // Set CLAUDE_PROJECTS_SCAN_DIRS env var to comma-separated paths to scan
  const scanDirs = process.env.CLAUDE_PROJECTS_SCAN_DIRS?.split(',').map((d) => d.trim()).filter(Boolean) || [];
  for (const scanDir of scanDirs) {
    if (!fs.existsSync(scanDir)) continue;
    try {
      for (const d1 of fs.readdirSync(scanDir)) {
        const p1 = path.join(scanDir, d1);
        if (fs.existsSync(path.join(p1, '.claude'))) paths.add(p1);
        try {
          if (fs.statSync(p1).isDirectory()) {
            for (const d2 of fs.readdirSync(p1)) {
              const p2 = path.join(p1, d2);
              if (fs.existsSync(path.join(p2, '.claude'))) paths.add(p2);
            }
          }
        } catch {
          // skip
        }
      }
    } catch {
      // skip
    }
  }

  return Array.from(paths);
}

export function discoverProjects(): ProjectSummary[] {
  const projects: ProjectSummary[] = [];
  const projectPaths = resolveProjectPaths();

  for (const decoded of projectPaths) {
    const claudeDir = path.join(decoded, '.claude');

    let agentCount = 0;
    let skillCount = 0;
    let hookCount = 0;

    const agentsDir = path.join(claudeDir, 'agents');
    if (fs.existsSync(agentsDir)) {
      agentCount = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')).length;
    }

    const skillsDir = path.join(claudeDir, 'skills');
    if (fs.existsSync(skillsDir)) {
      skillCount = fs.readdirSync(skillsDir).filter((d) => {
        try {
          return fs.statSync(path.join(skillsDir, d)).isDirectory();
        } catch {
          return false;
        }
      }).length;
    }

    const settingsPath = path.join(claudeDir, 'settings.json');
    if (fs.existsSync(settingsPath)) {
      hookCount = parseHooks(settingsPath).length;
    }

    if (agentCount > 0 || skillCount > 0 || hookCount > 0) {
      const overview = extractProjectOverview(decoded);
      projects.push({
        path: decoded,
        name: path.basename(decoded),
        encodedPath: Buffer.from(decoded).toString('base64'),
        description: overview.description,
        technologies: overview.technologies,
        agentCount,
        skillCount,
        hookCount,
      });
    }
  }

  return projects;
}

export function getProjectDetail(projectPath: string): ProjectConfig | null {
  return parseProject(projectPath);
}
