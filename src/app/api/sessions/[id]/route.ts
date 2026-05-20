import { NextRequest, NextResponse } from 'next/server';
import { parseConversation } from '@/lib/conversation';
import { renameSession, toggleFavorite } from '@/lib/sessions';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const conversation = await parseConversation(id);

  if (!conversation) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  return NextResponse.json(conversation);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();

  // Toggle favorite
  if (body.action === 'toggleFavorite') {
    const isFavorite = toggleFavorite(id);
    return NextResponse.json({ success: true, isFavorite });
  }

  // Rename
  const name = body.name as string;
  if (!name || typeof name !== 'string') {
    return NextResponse.json({ error: 'name is required' }, { status: 400 });
  }

  const success = renameSession(id, name.trim());
  if (!success) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
