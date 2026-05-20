import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { PROJECTS_DIR, CLAUDE_HOME } from '@/lib/claude-home';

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

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const fromParam = searchParams.get('from');
  const toParam = searchParams.get('to');

  const now = Date.now();
  const defaultFrom = now - 7 * 24 * 60 * 60 * 1000; // 7 days ago

  const from = fromParam ? Number(fromParam) : defaultFrom;
  const to = toParam ? Number(toParam) : now;

  const report: ActivityReport = {
    range: { from, to },
    sessionCount: 0,
    projectsWorkedOn: [],
    toolUsage: [],
    totalApiCalls: 0,
    totalOutputTokens: 0,
    totalCost: 0,
    totalFailures: 0,
    filesCreated: [],
    filesEdited: [],
    bashCommands: [],
    agentsSpawned: [],
    skillsInvoked: [],
    topPrompts: [],
    configChanges: [],
  };

  const projectCounts = new Map<string, number>();
  const toolCounts = new Map<string, number>();
  const editedFileCounts = new Map<string, number>();
  const bashCommandCounts = new Map<string, number>();
  const agentCounts = new Map<string, number>();
  const skillCounts = new Map<string, number>();
  const filesCreatedSet = new Set<string>();
  const allPrompts: Array<{ prompt: string; project: string; timestamp: number }> = [];

  if (!fs.existsSync(PROJECTS_DIR)) {
    return NextResponse.json(report);
  }

  // Iterate all conversation files
  for (const projDir of fs.readdirSync(PROJECTS_DIR)) {
    const projPath = path.join(PROJECTS_DIR, projDir);
    let stat;
    try {
      stat = fs.statSync(projPath);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) continue;

    for (const file of fs.readdirSync(projPath).filter((f) => f.endsWith('.jsonl'))) {
      const filePath = path.join(projPath, file);
      let fileStat;
      try {
        fileStat = fs.statSync(filePath);
      } catch {
        continue;
      }

      // Quick filter: skip files not modified in range
      if (fileStat.mtimeMs < from) continue;

      // Stream the file line by line, collecting only entries in range
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');
      let sessionInRange = false;
      let sessionProject = '';
      let firstUserPrompt = '';
      let firstUserPromptTs = 0;

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          const ts = msg.timestamp ? new Date(msg.timestamp).getTime() : 0;

          // Determine project from cwd
          if (!sessionProject && msg.cwd) sessionProject = msg.cwd;

          // Only count entries within range
          if (ts < from || ts > to) continue;

          sessionInRange = true;

          // Capture first user prompt
          if (!firstUserPrompt && msg.type === 'user') {
            const content = msg.message?.content;
            let text = '';
            if (typeof content === 'string') text = content.trim();
            else if (Array.isArray(content)) {
              for (const b of content) {
                if (b?.type === 'text' && b.text) {
                  text = b.text.trim();
                  break;
                }
              }
            }
            if (text && !text.startsWith('<') && text.length > 15) {
              firstUserPrompt = text.slice(0, 150);
              firstUserPromptTs = ts;
            }
          }

          // Process assistant tool calls
          if (msg.type === 'assistant' && msg.message) {
            const usage = msg.message.usage;
            if (usage) {
              report.totalApiCalls++;
              report.totalOutputTokens += usage.output_tokens || 0;
              report.totalCost +=
                ((usage.input_tokens || 0) * 15 +
                  (usage.output_tokens || 0) * 75 +
                  (usage.cache_creation_input_tokens || 0) * 3.75 +
                  (usage.cache_read_input_tokens || 0) * 0.3) /
                1_000_000;
            }

            const content = msg.message.content;
            if (Array.isArray(content)) {
              for (const block of content) {
                if (block?.type === 'tool_use') {
                  const name = block.name || 'unknown';
                  toolCounts.set(name, (toolCounts.get(name) || 0) + 1);

                  // Track specific tool usage
                  if (name === 'Write' && block.input?.file_path) {
                    filesCreatedSet.add(block.input.file_path);
                  }
                  if (name === 'Edit' && block.input?.file_path) {
                    const f = block.input.file_path;
                    editedFileCounts.set(f, (editedFileCounts.get(f) || 0) + 1);
                  }
                  if (name === 'Bash' && block.input?.command) {
                    const cmd = block.input.command.split(/\s+/)[0]; // first word
                    bashCommandCounts.set(cmd, (bashCommandCounts.get(cmd) || 0) + 1);
                  }
                  if (name === 'Agent') {
                    const desc = block.input?.description || block.input?.subagent_type || 'unknown';
                    agentCounts.set(desc, (agentCounts.get(desc) || 0) + 1);
                  }
                  if (name === 'Skill' && block.input?.skill) {
                    skillCounts.set(block.input.skill, (skillCounts.get(block.input.skill) || 0) + 1);
                  }
                }
              }
            }
          }

          // Failures from user tool_result with is_error
          if (msg.type === 'user' && Array.isArray(msg.message?.content)) {
            for (const block of msg.message.content) {
              if (block?.type === 'tool_result' && block.is_error === true) {
                report.totalFailures++;
              }
            }
          }
        } catch {
          // skip malformed lines
        }
      }

      if (sessionInRange) {
        report.sessionCount++;
        if (sessionProject) {
          projectCounts.set(sessionProject, (projectCounts.get(sessionProject) || 0) + 1);
        }
        if (firstUserPrompt) {
          allPrompts.push({ prompt: firstUserPrompt, project: sessionProject, timestamp: firstUserPromptTs });
        }
      }
    }
  }

  // Detect configuration file changes (new agents/skills/hooks)
  for (const projectPath of new Set(projectCounts.keys())) {
    const claudeDir = path.join(projectPath, '.claude');
    if (!fs.existsSync(claudeDir)) continue;

    // Check agents/
    const agentsDir = path.join(claudeDir, 'agents');
    if (fs.existsSync(agentsDir)) {
      try {
        for (const file of fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md'))) {
          const fp = path.join(agentsDir, file);
          const s = fs.statSync(fp);
          if (s.mtimeMs >= from && s.mtimeMs <= to) {
            report.configChanges.push({
              project: path.basename(projectPath),
              type: 'agent',
              name: file.replace('.md', ''),
              mtime: s.mtimeMs,
            });
          }
        }
      } catch {
        // skip
      }
    }

    // Check skills/
    const skillsDir = path.join(claudeDir, 'skills');
    if (fs.existsSync(skillsDir)) {
      try {
        for (const dir of fs.readdirSync(skillsDir)) {
          const skillPath = path.join(skillsDir, dir, 'SKILL.md');
          if (fs.existsSync(skillPath)) {
            const s = fs.statSync(skillPath);
            if (s.mtimeMs >= from && s.mtimeMs <= to) {
              report.configChanges.push({
                project: path.basename(projectPath),
                type: 'skill',
                name: dir,
                mtime: s.mtimeMs,
              });
            }
          }
        }
      } catch {
        // skip
      }
    }
  }

  // Also check global agents/skills
  const globalAgentsDir = path.join(CLAUDE_HOME, 'agents');
  if (fs.existsSync(globalAgentsDir)) {
    try {
      for (const file of fs.readdirSync(globalAgentsDir).filter((f) => f.endsWith('.md'))) {
        const fp = path.join(globalAgentsDir, file);
        const s = fs.statSync(fp);
        if (s.mtimeMs >= from && s.mtimeMs <= to) {
          report.configChanges.push({
            project: 'global',
            type: 'agent',
            name: file.replace('.md', ''),
            mtime: s.mtimeMs,
          });
        }
      }
    } catch {
      // skip
    }
  }

  // Build output arrays
  report.projectsWorkedOn = Array.from(projectCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([project, sessionCount]) => ({ project, sessionCount }));

  report.toolUsage = Array.from(toolCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  report.filesCreated = Array.from(filesCreatedSet).slice(0, 100);

  report.filesEdited = Array.from(editedFileCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([path, count]) => ({ path, count }));

  report.bashCommands = Array.from(bashCommandCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([command, count]) => ({ command, count }));

  report.agentsSpawned = Array.from(agentCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  report.skillsInvoked = Array.from(skillCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));

  report.topPrompts = allPrompts.sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);

  report.configChanges.sort((a, b) => b.mtime - a.mtime);
  report.totalCost = Math.round(report.totalCost * 100) / 100;

  return NextResponse.json(report);
}
