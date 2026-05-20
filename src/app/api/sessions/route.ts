import { NextRequest, NextResponse } from 'next/server';
import { listSessions, getUniqueProjects } from '@/lib/sessions';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const search = searchParams.get('search') || undefined;
  const project = searchParams.get('project') || undefined;
  const filter = (searchParams.get('filter') as 'live' | 'all' | 'favorites') || undefined;
  const liveOnly = searchParams.get('liveOnly') === 'true';
  const limit = Number(searchParams.get('limit')) || 50;
  const offset = Number(searchParams.get('offset')) || 0;

  const result = await listSessions({ search, project, filter, liveOnly, limit, offset });
  const projects = getUniqueProjects();

  return NextResponse.json({ ...result, projects });
}
