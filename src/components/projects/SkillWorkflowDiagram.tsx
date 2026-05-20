'use client';

import { useMemo } from 'react';
import { ReactFlow, Background, Controls, type Node, type Edge } from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import type { SkillConfig } from '@/lib/types';
import '@xyflow/react/dist/style.css';

const NODE_WIDTH = 240;
const PHASE_HEIGHT = 60;
const STEP_HEIGHT = 40;

function layoutGraph(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', nodesep: 30, ranksep: 50 });

  nodes.forEach((n) => {
    const h = n.data.isPhase ? PHASE_HEIGHT : STEP_HEIGHT;
    g.setNode(n.id, { width: NODE_WIDTH, height: h });
  });
  edges.forEach((e) => g.setEdge(e.source, e.target));

  dagre.layout(g);

  return {
    nodes: nodes.map((n) => {
      const pos = g.node(n.id);
      const h = n.data.isPhase ? PHASE_HEIGHT : STEP_HEIGHT;
      return { ...n, position: { x: pos.x - NODE_WIDTH / 2, y: pos.y - h / 2 } };
    }),
    edges,
  };
}

export function SkillWorkflowDiagram({ skill }: { skill: SkillConfig }) {
  const { nodes, edges } = useMemo(() => {
    const rawNodes: Node[] = [];
    const rawEdges: Edge[] = [];

    if (skill.workflowPhases.length === 0) return { nodes: [], edges: [] };

    let prevId: string | null = null;

    for (const phase of skill.workflowPhases) {
      const phaseId = phase.id;

      // Phase node
      rawNodes.push({
        id: phaseId,
        data: {
          label: (
            <div className="text-center">
              <div className="text-xs font-medium text-purple-300">{phase.title}</div>
            </div>
          ),
          isPhase: true,
        },
        position: { x: 0, y: 0 },
        style: {
          background: 'rgb(30, 20, 50)',
          border: '1px solid rgb(139, 92, 246)',
          borderRadius: '8px',
          padding: '8px 12px',
          width: NODE_WIDTH,
        },
      });

      if (prevId) {
        rawEdges.push({
          id: `${prevId}-${phaseId}`,
          source: prevId,
          target: phaseId,
          style: { stroke: '#6366f1' },
        });
      }

      let lastStepId = phaseId;

      // Step nodes
      for (const step of phase.steps) {
        const stepId = `${phaseId}-step-${step.number}`;
        rawNodes.push({
          id: stepId,
          data: {
            label: (
              <div className="text-[11px] text-muted leading-tight truncate">{step.text}</div>
            ),
            isPhase: false,
          },
          position: { x: 0, y: 0 },
          style: {
            background: 'rgb(22, 27, 34)',
            border: '1px solid rgb(48, 54, 61)',
            borderRadius: '4px',
            padding: '6px 10px',
            width: NODE_WIDTH,
          },
        });

        rawEdges.push({
          id: `${lastStepId}-${stepId}`,
          source: lastStepId,
          target: stepId,
          style: { stroke: '#30363d' },
        });

        lastStepId = stepId;
      }

      prevId = lastStepId;
    }

    // Add referenced agent nodes
    for (const agentSlug of skill.referencedAgents) {
      const agentId = `ref-agent-${agentSlug}`;
      rawNodes.push({
        id: agentId,
        data: {
          label: (
            <div className="text-center">
              <div className="text-[10px] text-cyan-400 font-medium uppercase tracking-wider mb-0.5">Agent</div>
              <div className="text-xs font-medium text-foreground">{agentSlug}</div>
            </div>
          ),
          isPhase: false,
        },
        position: { x: 0, y: 0 },
        style: {
          background: 'rgb(20, 30, 40)',
          border: '1px solid rgb(34, 211, 238)',
          borderRadius: '12px',
          padding: '8px',
          width: NODE_WIDTH,
        },
      });

      // Connect from last phase
      if (prevId) {
        rawEdges.push({
          id: `${prevId}-${agentId}`,
          source: prevId,
          target: agentId,
          label: 'launches',
          style: { stroke: '#22d3ee', strokeDasharray: '5 5' },
          labelStyle: { fill: '#8b949e', fontSize: 10 },
        });
      }
    }

    if (rawNodes.length === 0) return { nodes: [], edges: [] };
    return layoutGraph(rawNodes, rawEdges);
  }, [skill]);

  if (nodes.length === 0) {
    return <div className="text-center text-muted py-4 text-sm">No workflow phases detected</div>;
  }

  const height = Math.max(400, nodes.length * 60 + 100);

  return (
    <div style={{ height: `${Math.min(height, 700)}px` }} className="bg-background rounded-lg border border-border">
      <ReactFlow nodes={nodes} edges={edges} fitView colorMode="dark">
        <Background color="#30363d" gap={20} />
        <Controls />
      </ReactFlow>
    </div>
  );
}
