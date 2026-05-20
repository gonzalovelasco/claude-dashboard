'use client';

import { useMemo } from 'react';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type { AgentConfig } from '@/lib/types';
import '@xyflow/react/dist/style.css';

const AGENT_COLORS: Record<string, string> = {
  pink: '#f472b6',
  cyan: '#22d3ee',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
};

function layoutGraph(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'LR', nodesep: 40, ranksep: 80 });

  nodes.forEach((n) => {
    const w = n.data.isAgent ? 220 : 140;
    const h = n.data.isAgent ? 100 : 36;
    g.setNode(n.id, { width: w, height: h });
  });
  edges.forEach((e) => g.setEdge(e.source, e.target));

  dagre.layout(g);

  return {
    nodes: nodes.map((n) => {
      const pos = g.node(n.id);
      const w = n.data.isAgent ? 220 : 140;
      const h = n.data.isAgent ? 100 : 36;
      return { ...n, position: { x: pos.x - w / 2, y: pos.y - h / 2 } };
    }),
    edges,
  };
}

export function AgentCapabilityMap({ agents }: { agents: AgentConfig[] }) {
  const { nodes, edges } = useMemo(() => {
    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];
    const toolNodes = new Set<string>();

    for (const agent of agents) {
      const color = AGENT_COLORS[agent.color || ''] || '#8b949e';

      rawNodes.push({
        id: `agent-${agent.slug}`,
        data: {
          label: (
            <div className="text-center">
              <div className="text-xs font-medium" style={{ color }}>
                {agent.name}
              </div>
              <div className="flex items-center justify-center gap-1.5 mt-1">
                {agent.model && (
                  <span className="text-[10px] bg-surface px-1.5 py-0.5 rounded text-muted">{agent.model}</span>
                )}
                {agent.memory && (
                  <span className="text-[10px] bg-surface px-1.5 py-0.5 rounded text-muted">{agent.memory}</span>
                )}
              </div>
            </div>
          ),
          isAgent: true,
        },
        position: { x: 0, y: 0 },
        style: {
          background: 'rgb(20, 30, 40)',
          border: `2px solid ${color}`,
          borderRadius: '12px',
          padding: '10px',
          width: 220,
        },
      });

      // Add tool nodes for this agent
      const tools = agent.allowedTools || [];
      for (const tool of tools.slice(0, 8)) {
        const toolId = `tool-${tool.replace(/[^a-zA-Z0-9]/g, '-')}`;
        if (!toolNodes.has(toolId)) {
          toolNodes.add(toolId);
          rawNodes.push({
            id: toolId,
            data: {
              label: <div className="text-[10px] text-muted text-center truncate">{tool}</div>,
              isAgent: false,
            },
            position: { x: 0, y: 0 },
            style: {
              background: 'rgb(22, 27, 34)',
              border: '1px solid rgb(48, 54, 61)',
              borderRadius: '4px',
              padding: '4px 8px',
              width: 140,
            },
          });
        }

        rawEdges.push({
          id: `agent-${agent.slug}-${toolId}`,
          source: `agent-${agent.slug}`,
          target: toolId,
          style: { stroke: '#30363d' },
        });
      }
    }

    if (rawNodes.length === 0) return { nodes: [], edges: [] };
    return layoutGraph(rawNodes, rawEdges);
  }, [agents]);

  if (agents.length === 0) {
    return <div className="text-center text-muted py-8">No agents configured</div>;
  }

  return (
    <div className="h-[500px] bg-background rounded-lg border border-border">
      <ReactFlow nodes={nodes} edges={edges} fitView colorMode="dark">
        <Background color="#30363d" gap={20} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
