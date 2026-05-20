import { NextRequest, NextResponse } from 'next/server';
import { spawnSession, listLiveSessions } from '@/lib/process-manager';
import type { LiveSessionConfig } from '@/lib/types';

export async function POST(request: NextRequest) {
  const body = (await request.json()) as LiveSessionConfig;

  if (!body.prompt || !body.cwd) {
    return NextResponse.json({ error: 'prompt and cwd are required' }, { status: 400 });
  }

  const { sessionId, pid } = spawnSession(body);
  return NextResponse.json({ sessionId, pid });
}

export async function GET() {
  const sessions = listLiveSessions();
  return NextResponse.json({ sessions });
}
