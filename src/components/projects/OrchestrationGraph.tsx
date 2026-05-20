'use client';

import { useMemo } from 'react';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type { ProjectConfig } from '@/lib/types';
import '@xyflow/react/dist/style.css';

const NODE_WIDTH = 200;
const NODE_HEIGHT = 80;

function getLayoutedElements(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 80 });

  nodes.forEach((node) => g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT }));
  edges.forEach((edge) => g.setEdge(edge.source, edge.target));

  dagre.layout(g);

  const layouted = nodes.map((node) => {
    const pos = g.node(node.id);
    return { ...node, position: { x: pos.x - NODE_WIDTH / 2, y: pos.y - NODE_HEIGHT / 2 } };
  });

  return { nodes: layouted, edges };
}

const AGENT_COLORS: Record<string, string> = {
  pink: '#f472b6',
  cyan: '#22d3ee',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
};

export function OrchestrationGraph({ project }: { project: ProjectConfig }) {
  const { nodes, edges } = useMemo(() => {
    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];

    // Add skill nodes
    for (const skill of project.skills) {
      rawNodes.push({
        id: `skill-${skill.slug}`,
        data: {
          label: (
            <div className="text-center">
              <div className="text-[10px] text-purple-400 font-medium uppercase tracking-wider mb-0.5">Skill</div>
              <div className="text-xs font-medium text-foreground">{skill.name}</div>
              {skill.argumentHint && <div className="text-[10px] text-muted mt-0.5">{skill.argumentHint}</div>}
            </div>
          ),
        },
        position: { x: 0, y: 0 },
        style: {
          background: 'rgb(30, 20, 50)',
          border: '1px solid rgb(139, 92, 246)',
          borderRadius: '4px',
          padding: '8px',
          width: NODE_WIDTH,
        },
      });
    }

    // Add agent nodes
    for (const agent of project.agents) {
      const color = AGENT_COLORS[agent.color || ''] || '#8b949e';
      rawNodes.push({
        id: `agent-${agent.slug}`,
        data: {
          label: (
            <div className="text-center">
              <div className="text-[10px] font-medium uppercase tracking-wider mb-0.5" style={{ color }}>
                Agent
              </div>
              <div className="text-xs font-medium text-foreground">{agent.name}</div>
              {agent.model && <div className="text-[10px] text-muted mt-0.5">{agent.model}</div>}
            </div>
          ),
        },
        position: { x: 0, y: 0 },
        style: {
          background: 'rgb(20, 30, 40)',
          border: `1px solid ${color}`,
          borderRadius: '12px',
          padding: '8px',
          width: NODE_WIDTH,
        },
      });
    }

    // Add hook nodes
    for (const hook of project.hooks) {
      const id = `hook-${hook.event}-${hook.matcher}`;
      if (!rawNodes.find((n) => n.id === id)) {
        rawNodes.push({
          id,
          data: {
            label: (
              <div className="text-center">
                <div className="text-[10px] text-yellow-400 font-medium uppercase tracking-wider mb-0.5">Hook</div>
                <div className="text-xs font-medium text-foreground">{hook.description}</div>
                <div className="text-[10px] text-muted mt-0.5">{hook.event}</div>
              </div>
            ),
          },
          position: { x: 0, y: 0 },
          style: {
            background: 'rgb(40, 30, 15)',
            border: '1px solid rgb(234, 179, 8)',
            borderRadius: '4px',
            padding: '8px',
            width: NODE_WIDTH,
          },
        });
      }
    }

    // Add orchestration edges
    for (const edge of project.orchestrationEdges) {
      const sourceId = `${edge.sourceType}-${edge.sourceSlug}`;
      const targetId = `${edge.targetType}-${edge.targetSlug}`;

      rawEdges.push({
        id: `${sourceId}-${targetId}`,
        source: sourceId,
        target: targetId,
        label: edge.relationship,
        style: {
          stroke: edge.relationship === 'reviews' ? '#f472b6' : edge.relationship === 'orchestrates' ? '#a78bfa' : '#60a5fa',
          strokeDasharray: edge.relationship === 'orchestrates' ? '5 5' : undefined,
        },
        labelStyle: { fill: '#8b949e', fontSize: 10 },
      });
    }

    if (rawNodes.length === 0) return { nodes: [], edges: [] };
    return getLayoutedElements(rawNodes, rawEdges);
  }, [project]);

  if (nodes.length === 0) {
    return <div className="text-center text-muted py-8">No orchestration relationships found</div>;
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
