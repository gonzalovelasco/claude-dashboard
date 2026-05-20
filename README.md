# Claude Dashboard

A web dashboard for viewing and managing [Claude Code](https://claude.ai/code) CLI sessions, project configurations, and workflows.

Claude Code doesn't have a built-in way to see all your sessions at once, monitor context usage across sessions, or visualize how your skills and agents relate to each other. This dashboard fills that gap.

## Features

### Sessions
- **Live session monitoring** with 10s auto-refresh
- Session cards showing name, summary, status (Waiting for input / Thinking), plan mode badge, context window % bar, model
- **Rename sessions** inline from the UI
- **Open sessions in terminal** directly from the dashboard
- Search and filter by project, with Live/All toggle
- Full **conversation viewer** with markdown rendering, collapsible tool use blocks, thinking blocks, and compact tool result display

### Live Sessions
- Launch new Claude Code sessions with configurable prompt, working directory, budget, and permission mode
- Real-time streaming output via Server-Sent Events
- Multi-pane resizable layout for monitoring multiple sessions

### Projects
- Auto-discovers projects with `.claude/` configurations
- Shows project description (from CLAUDE.md), tech stack (from package.json), and config counts
- **Orchestration graph** — interactive React Flow diagram showing how skills call agents
- **Skill workflow diagrams** — flowcharts showing each skill's phases and steps
- **Agent capability map** — shows agents with their allowed tools, models, and memory types
- **Hook pipeline** — PreToolUse / PostToolUse flow visualization
- **Config tab** — global settings, installed plugins, teams, MCP servers, and persistent memories

### Recommendations
- AI-powered analysis of your project's Claude Code configuration
- Suggests new agents, skills, hooks, and memory entries based on your tech stack
- Requires an Anthropic API key (optional feature)

## Quick Start

```bash
git clone https://github.com/your-username/claude-dashboard.git
cd claude-dashboard
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The dashboard reads your local `~/.claude/` directory — no database or external services needed.

## Configuration

Copy `.env.example` to `.env.local` and configure as needed:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | No | Enables the Recommendations feature. Get one at [console.anthropic.com](https://console.anthropic.com/settings/keys) |
| `CLAUDE_HOME` | No | Override the default Claude home directory (defaults to `~/.claude`) |
| `CLAUDE_PROJECTS_SCAN_DIRS` | No | Comma-separated directories to scan for projects with `.claude/` configs. Projects are also auto-discovered from your session history |

## How It Works

The dashboard reads directly from Claude Code's local file system:

| Data | Source | Format |
|------|--------|--------|
| Session history | `~/.claude/history.jsonl` | JSONL with user inputs, timestamps, session IDs |
| Session metadata | `~/.claude/sessions/*.json` | PID, session ID, working directory, name |
| Conversations | `~/.claude/projects/{path}/*.jsonl` | Full message history with tool calls |
| Project configs | `{project}/.claude/agents/*.md` | Agent definitions with frontmatter |
| Skills | `{project}/.claude/skills/*/SKILL.md` | Skill definitions with workflow phases |
| Hooks | `{project}/.claude/settings.json` | Pre/Post tool use hooks |

No data leaves your machine (except the optional Recommendations feature which calls the Anthropic API).

## Tech Stack

- **Next.js 15** (App Router) + **React 19**
- **Tailwind CSS** for styling
- **React Flow** (@xyflow/react) for interactive diagrams
- **SWR** for data fetching with auto-refresh
- **gray-matter** for parsing agent/skill markdown frontmatter
- **react-markdown** + rehype-highlight for conversation rendering

## Project Structure

```
src/
├── app/
│   ├── page.tsx                    # Sessions list (default page)
│   ├── sessions/[id]/page.tsx      # Conversation viewer
│   ├── live/page.tsx               # Live session launcher
│   ├── projects/page.tsx           # Project list
│   ├── projects/[path]/page.tsx    # Project detail with diagrams
│   ├── recommendations/page.tsx    # AI recommendations
│   └── api/                        # API routes
├── lib/
│   ├── claude-home.ts              # Path resolver for ~/.claude
│   ├── sessions.ts                 # Session listing, rename, terminal open
│   ├── conversation.ts             # Conversation JSONL parser
│   ├── projects.ts                 # Project discovery, agent/skill/hook parsing
│   └── process-manager.ts          # Live session process spawning
├── components/
│   ├── sessions/                   # SessionCard, SessionList, SessionFilters
│   ├── conversation/               # MessageBubble, ToolUseBlock, ThinkingBlock
│   ├── projects/                   # OrchestrationGraph, SkillWorkflowDiagram, etc.
│   └── layout/                     # Sidebar
└── hooks/                          # SWR hooks for data fetching
```

## Platform Support

- **macOS**: Full support including "Open in Terminal" feature
- **Linux**: Full support, terminal open uses `x-terminal-emulator` / `gnome-terminal`
- **Windows**: Session viewing works, terminal open uses `cmd`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and guidelines.

## License

[MIT](LICENSE)
