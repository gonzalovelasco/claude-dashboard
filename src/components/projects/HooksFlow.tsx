'use client';

import { useMemo } from 'react';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import type { HookConfig } from '@/lib/types';
import '@xyflow/react/dist/style.css';

export function HooksFlow({ hooks }: { hooks: HookConfig[] }) {
  const { nodes, edges } = useMemo(() => {
    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];

    if (hooks.length === 0) return { nodes: [], edges: [] };

    // Group hooks by event
    const groups = new Map<string, HookConfig[]>();
    for (const hook of hooks) {
      const existing = groups.get(hook.event) || [];
      existing.push(hook);
      groups.set(hook.event, existing);
    }

    // Layout: events as columns, hooks as rows
    const eventOrder = ['PreToolUse', 'PostToolUse', 'Notification'];
    let col = 0;

    // Central "Action" node
    rawNodes.push({
      id: 'action',
      data: {
        label: (
          <div className="text-center">
            <div className="text-xs font-medium text-accent">Tool Action</div>
            <div className="text-[10px] text-muted">Write / Edit / Bash</div>
          </div>
        ),
      },
      position: { x: 300, y: 150 },
      style: {
        background: 'rgb(20, 30, 50)',
        border: '2px solid rgb(88, 166, 255)',
        borderRadius: '12px',
        padding: '12px',
        width: 160,
      },
    });

    for (const event of eventOrder) {
      const eventHooks = groups.get(event);
      if (!eventHooks) continue;

      const xBase = event === 'PreToolUse' ? 0 : event === 'PostToolUse' ? 600 : 300;
      const yBase = event === 'Notification' ? 0 : 50;

      eventHooks.forEach((hook, i) => {
        const id = `hook-${col}-${i}`;
        const isBlocking = hook.command.includes('exit 1');
        const color = isBlocking ? '#f85149' : event === 'PreToolUse' ? '#d29922' : '#3fb950';

        rawNodes.push({
          id,
          data: {
            label: (
              <div className="text-center">
                <div className="text-[10px] font-medium uppercase tracking-wider mb-0.5" style={{ color }}>
                  {event}
                </div>
                <div className="text-xs text-foreground">{hook.description}</div>
                <div className="text-[10px] text-muted mt-0.5">on: {hook.matcher}</div>
              </div>
            ),
          },
          position: { x: xBase, y: yBase + i * 100 },
          style: {
            background: 'rgb(22, 27, 34)',
            border: `1px solid ${color}`,
            borderRadius: '8px',
            padding: '8px',
            width: 200,
          },
        });

        // Connect to action node
        if (event === 'PreToolUse') {
          rawEdges.push({
            id: `${id}-action`,
            source: id,
            target: 'action',
            label: isBlocking ? 'blocks' : 'before',
            style: { stroke: color, strokeDasharray: isBlocking ? '5 5' : undefined },
            labelStyle: { fill: '#8b949e', fontSize: 10 },
          });
        } else if (event === 'PostToolUse') {
          rawEdges.push({
            id: `action-${id}`,
            source: 'action',
            target: id,
            label: 'after',
            style: { stroke: color },
            labelStyle: { fill: '#8b949e', fontSize: 10 },
          });
        }
      });

      col++;
    }

    return { nodes: rawNodes, edges: rawEdges };
  }, [hooks]);

  if (hooks.length === 0) {
    return <div className="text-center text-muted py-8">No hooks configured</div>;
  }

  return (
    <div className="h-[400px] bg-background rounded-lg border border-border">
      <ReactFlow nodes={nodes} edges={edges} fitView colorMode="dark">
        <Background color="#30363d" gap={20} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
