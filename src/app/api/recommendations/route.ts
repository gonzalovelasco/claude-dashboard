import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import Anthropic from '@anthropic-ai/sdk';
import { getProjectDetail } from '@/lib/projects';
import { HISTORY_PATH, PROJECTS_DIR } from '@/lib/claude-home';

// --- Session history analysis ---

interface SessionPattern {
  repeatedPrompts: Array<{ prompt: string; count: number }>;
  commonIntents: string[];
  topKeywords: Array<{ word: string; count: number }>;
  sessionCount: number;
}

async function analyzeSessionHistory(projectPath: string): Promise<SessionPattern> {
  const repeatedMap = new Map<string, number>();
  const intents: string[] = [];
  let sessionCount = 0;

  // 1. Scan history.jsonl for repeated prompts in this project
  if (fs.existsSync(HISTORY_PATH)) {
    const rl = readline.createInterface({ input: fs.createReadStream(HISTORY_PATH), crlfDelay: Infinity });
    for await (const line of rl) {
      try {
        const d = JSON.parse(line);
        if (d.project !== projectPath) continue;
        const msg = (d.display || '').trim();
        if (!msg || msg.startsWith('/') || msg.length < 10) continue;
        const key = msg.toLowerCase().slice(0, 80);
        repeatedMap.set(key, (repeatedMap.get(key) || 0) + 1);
      } catch {
        // skip
      }
    }
  }

  // 2. Read first user message from each session (the intent) for this project
  if (fs.existsSync(PROJECTS_DIR)) {
    for (const dir of fs.readdirSync(PROJECTS_DIR)) {
      const projDir = path.join(PROJECTS_DIR, dir);
      if (!fs.statSync(projDir).isDirectory()) continue;

      for (const file of fs.readdirSync(projDir).filter((f) => f.endsWith('.jsonl'))) {
        sessionCount++;
        const filePath = path.join(projDir, file);
        try {
          // Read first 8KB to find first user message
          const stat = fs.statSync(filePath);
          const fd = fs.openSync(filePath, 'r');
          const buf = Buffer.alloc(Math.min(8192, stat.size));
          fs.readSync(fd, buf, 0, buf.length, 0);
          fs.closeSync(fd);

          for (const line of buf.toString('utf-8').split('\n')) {
            if (!line.trim()) continue;
            try {
              const msg = JSON.parse(line);
              if (msg.type !== 'user') continue;
              if (msg.cwd !== projectPath && !msg.cwd?.startsWith(projectPath)) continue;

              const content = msg.message?.content;
              let text = '';
              if (typeof content === 'string') text = content.trim();
              else if (Array.isArray(content)) {
                for (const b of content) {
                  if (b?.type === 'text' && b.text) { text = b.text.trim(); break; }
                }
              }
              if (text && !text.startsWith('<') && !text.startsWith('/init') && text.length > 15) {
                intents.push(text.slice(0, 150));
              }
              break;
            } catch {
              continue;
            }
          }
        } catch {
          // skip
        }
      }
    }
  }

  // 3. Find repeated prompts (2+ occurrences)
  const repeated = Array.from(repeatedMap.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([prompt, count]) => ({ prompt, count }));

  // 4. Extract common keywords from intents
  const wordCount = new Map<string, number>();
  const stopWords = new Set(['want', 'this', 'that', 'with', 'from', 'have', 'like', 'need', 'here', 'there', 'what', 'when', 'using', 'make', 'should']);
  for (const intent of intents) {
    for (const w of intent.toLowerCase().split(/\s+/)) {
      if (w.length > 3 && !stopWords.has(w)) {
        wordCount.set(w, (wordCount.get(w) || 0) + 1);
      }
    }
  }
  const topKeywords = Array.from(wordCount.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word, count]) => ({ word, count }));

  return {
    repeatedPrompts: repeated,
    commonIntents: intents.slice(0, 15),
    topKeywords,
    sessionCount,
  };
}

export async function POST(request: NextRequest) {
  const { projectPath } = await request.json();

  if (!projectPath) {
    return NextResponse.json({ error: 'projectPath is required' }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'ANTHROPIC_API_KEY not configured. Add it to .env.local' },
      { status: 500 }
    );
  }

  const project = getProjectDetail(projectPath);
  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  // Analyze session history for patterns
  const patterns = await analyzeSessionHistory(projectPath);

  // Build context
  const agentList = project.agents.map((a) => `- ${a.name} (${a.model}): ${a.description}`).join('\n');
  const skillList = project.skills.map((s) => `- /${s.slug}: ${s.description}`).join('\n');
  const hookList = project.hooks.map((h) => `- ${h.event} on ${h.matcher}: ${h.description}`).join('\n');
  const techList = project.overview.technologies.join(', ');
  const memoryList = project.globalConfig?.memories.map((m) => `- ${m.name} (${m.type}, from ${m.source}): ${m.description}`).join('\n') || 'None';

  const repeatedPromptsText = patterns.repeatedPrompts.length > 0
    ? patterns.repeatedPrompts.map((p) => `- "${p.prompt}" (${p.count} times)`).join('\n')
    : 'No significantly repeated prompts detected';

  const intentsText = patterns.commonIntents.length > 0
    ? patterns.commonIntents.map((i) => `- "${i}"`).join('\n')
    : 'No session intents available';

  const keywordsText = patterns.topKeywords.map((k) => `${k.word} (${k.count}x)`).join(', ');

  const prompt = `You are an expert Claude Code configuration advisor. Analyze this project's configuration AND the user's actual session history to provide highly personalized recommendations.

## Project: ${project.name}
${project.overview.description}

**Technologies:** ${techList}
**Package Manager:** ${project.overview.packageManager || 'unknown'}
**Total sessions analyzed:** ${patterns.sessionCount}

## Current .claude/ Configuration

### Agents (${project.agents.length})
${agentList || 'None configured'}

### Skills (${project.skills.length})
${skillList || 'None configured'}

### Hooks (${project.hooks.length})
${hookList || 'None configured'}

### Memories (${project.globalConfig?.memories.length || 0})
${memoryList}

## Session History Analysis

### Repeated Prompts (things the user keeps asking — should become skills or hooks)
${repeatedPromptsText}

### Common Session Intents (what the user typically works on)
${intentsText}

### Most Common Keywords Across Sessions
${keywordsText}

## Task

Based on BOTH the project configuration AND the actual usage patterns, provide recommendations. Pay special attention to:

1. **Repeated prompts → Skills**: If the user keeps asking the same thing, suggest creating a skill for it
2. **Common workflows → Hooks**: If certain actions always follow others, suggest hooks
3. **Missing automation**: If the user frequently does tasks manually that could be automated
4. **Agent gaps**: Based on what the user works on, suggest agents they don't have
5. **Memory suggestions**: Based on patterns, suggest useful memories to add
6. **Workflow optimizations**: Suggest improvements based on how the user actually works

Respond in this exact JSON format (no markdown, just raw JSON):
{
  "recommendations": [
    {
      "category": "agent" | "skill" | "hook" | "memory" | "workflow",
      "title": "Short title",
      "description": "What to add and why — reference specific patterns you detected",
      "priority": "high" | "medium" | "low",
      "detectedPattern": "The specific usage pattern that triggered this recommendation",
      "example": "Optional: example config snippet or file content"
    }
  ]
}`;

  try {
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = message.content[0].type === 'text' ? message.content[0].text : '';

    try {
      const parsed = JSON.parse(text);
      return NextResponse.json({ ...parsed, patterns });
    } catch {
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[1]);
        return NextResponse.json({ ...parsed, patterns });
      }
      return NextResponse.json({ recommendations: [], patterns, raw: text });
    }
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: `API call failed: ${errMessage}` }, { status: 500 });
  }
}
