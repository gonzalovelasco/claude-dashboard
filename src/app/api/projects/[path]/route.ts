import { NextRequest, NextResponse } from 'next/server';
import { getProjectDetail } from '@/lib/projects';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ path: string }> }) {
  const { path: encodedPath } = await params;

  let projectPath: string;
  try {
    projectPath = Buffer.from(decodeURIComponent(encodedPath), 'base64').toString('utf-8');
  } catch {
    return NextResponse.json({ error: 'Invalid path encoding' }, { status: 400 });
  }

  const project = getProjectDetail(projectPath);
  if (!project) {
    return NextResponse.json({ error: 'Project not found or has no .claude/ configuration' }, { status: 404 });
  }

  return NextResponse.json(project);
}
