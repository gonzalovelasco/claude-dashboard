# Contributing to Claude Dashboard

Thanks for your interest in contributing!

## Development Setup

```bash
git clone https://github.com/your-username/claude-dashboard.git
cd claude-dashboard
npm install
npm run dev
```

The dashboard reads from `~/.claude/` so you'll need [Claude Code](https://claude.ai/code) installed with at least one session in your history.

## Making Changes

1. Create a branch: `git checkout -b my-feature`
2. Make your changes
3. Run the build: `npm run build`
4. Run the linter: `npm run lint`
5. Test manually at `http://localhost:3000`
6. Submit a pull request

## Code Style

- TypeScript with strict types (no `any`)
- Tailwind CSS for styling (dark theme using CSS custom properties)
- Next.js App Router conventions
- SWR for client-side data fetching

## Architecture

- **`src/lib/`** — Server-side data layer. Reads Claude Code's local files (JSONL, JSON, markdown). No database.
- **`src/app/api/`** — Next.js Route Handlers. Thin wrappers around lib functions.
- **`src/components/`** — React client components. Use SWR hooks for data.
- **`src/hooks/`** — SWR-based data fetching hooks.

## Adding a New Feature

1. Add types to `src/lib/types.ts`
2. Add data parsing to the appropriate `src/lib/*.ts` file
3. Add an API route in `src/app/api/`
4. Add a SWR hook in `src/hooks/`
5. Build the UI components in `src/components/`

## Reporting Issues

Please include:
- Your OS (macOS/Linux/Windows)
- Claude Code version (`claude --version`)
- Steps to reproduce
