import { NextRequest, NextResponse } from 'next/server';
import { openSessionInTerminal } from '@/lib/sessions';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const success = await openSessionInTerminal(id);

  if (!success) {
    return NextResponse.json({ error: 'Failed to open session in terminal' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
