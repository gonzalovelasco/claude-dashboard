import { NextRequest } from 'next/server';
import { getSession, addListener, killSession } from '@/lib/process-manager';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(id);

  if (!session) {
    return new Response(JSON.stringify({ error: 'Live session not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          // stream closed
        }
      };

      // Send initial status
      send(`[Connected to session ${id}, status: ${session.status}]`);

      const removeListener = addListener(id, (data) => {
        send(data);
        // Close stream when process ends
        if (data.includes('[Process exited') || data.includes('[Process error')) {
          setTimeout(() => {
            try {
              controller.close();
            } catch {
              // already closed
            }
          }, 100);
        }
      });

      // Handle client disconnect
      _request.signal.addEventListener('abort', () => {
        removeListener();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const killed = killSession(id);

  if (!killed) {
    return new Response(JSON.stringify({ error: 'Session not found or already stopped' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
