'use client';

import { useState, Fragment } from 'react';
import { LaunchForm } from '@/components/live/LaunchForm';
import { LiveSessionPanel } from '@/components/live/LiveSessionPanel';
import { Group, Panel, Separator } from 'react-resizable-panels';

export default function LivePage() {
  const [activeSessions, setActiveSessions] = useState<string[]>([]);

  const handleLaunch = (sessionId: string) => {
    setActiveSessions((prev) => [...prev, sessionId]);
  };

  const handleClose = (sessionId: string) => {
    setActiveSessions((prev) => prev.filter((id) => id !== sessionId));
  };

  return (
    <div className="flex flex-col h-full p-6">
      <div className="mb-4">
        <h2 className="text-2xl font-bold text-foreground">Live Sessions</h2>
        <p className="text-sm text-muted mt-1">Launch and monitor Claude Code sessions in real-time</p>
      </div>

      <LaunchForm onLaunch={handleLaunch} />

      {activeSessions.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted text-sm">No active sessions. Launch one above.</p>
        </div>
      ) : activeSessions.length === 1 ? (
        <div className="flex-1 min-h-0">
          <LiveSessionPanel sessionId={activeSessions[0]} onClose={() => handleClose(activeSessions[0])} />
        </div>
      ) : (
        <div className="flex-1 min-h-0">
          <Group orientation="horizontal">
            {activeSessions.map((sessionId, index) => (
              <Fragment key={sessionId}>
                {index > 0 && <Separator className="w-1 bg-border hover:bg-accent transition-colors cursor-col-resize" />}
                <Panel minSize={20} defaultSize={Math.floor(100 / activeSessions.length)}>
                  <LiveSessionPanel sessionId={sessionId} onClose={() => handleClose(sessionId)} />
                </Panel>
              </Fragment>
            ))}
          </Group>
        </div>
      )}
    </div>
  );
}
