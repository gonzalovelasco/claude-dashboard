'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useProjectDetail } from '@/hooks/useProjects';
import { OrchestrationGraph } from '@/components/projects/OrchestrationGraph';
import { SkillWorkflowDiagram } from '@/components/projects/SkillWorkflowDiagram';
import { AgentCapabilityMap } from '@/components/projects/AgentCapabilityMap';
import { HooksFlow } from '@/components/projects/HooksFlow';

const TABS = ['Overview', 'Skills', 'Agents', 'Hooks', 'Config'] as const;
type Tab = (typeof TABS)[number];

export default function ProjectDetailPage() {
  const params = useParams();
  const encodedPath = params.path as string;
  const [activeTab, setActiveTab] = useState<Tab>('Overview');

  const { project, isLoading, error } = useProjectDetail(decodeURIComponent(encodedPath));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted animate-pulse">Loading project...</div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-error">Failed to load project</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-3 border-b border-border">
        <div className="flex items-center gap-3 mb-2">
          <Link href="/projects" className="text-muted hover:text-foreground text-sm transition-colors">
            &larr; Projects
          </Link>
        </div>
        <h2 className="text-xl font-bold text-foreground">{project.name}</h2>
        <p className="text-xs text-muted mt-0.5">{project.path}</p>
        <div className="flex items-center gap-3 mt-2">
          {project.agents.length > 0 && (
            <span className="text-xs bg-cyan-900/20 text-cyan-400 px-2 py-0.5 rounded">
              {project.agents.length} agents
            </span>
          )}
          {project.skills.length > 0 && (
            <span className="text-xs bg-purple-900/20 text-purple-400 px-2 py-0.5 rounded">
              {project.skills.length} skills
            </span>
          )}
          {project.hooks.length > 0 && (
            <span className="text-xs bg-yellow-900/20 text-yellow-400 px-2 py-0.5 rounded">
              {project.hooks.length} hooks
            </span>
          )}
          {project.orchestrationEdges.length > 0 && (
            <span className="text-xs bg-accent/20 text-accent px-2 py-0.5 rounded">
              {project.orchestrationEdges.length} relationships
            </span>
          )}
        </div>
        {/* Overview */}
        <p className="text-xs text-muted mt-2 leading-relaxed max-w-2xl">{project.overview.description}</p>
        {project.overview.technologies.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {project.overview.technologies.map((tech) => (
              <span key={tech} className="text-[10px] bg-background text-foreground/70 px-1.5 py-0.5 rounded border border-border">
                {tech}
              </span>
            ))}
            {project.overview.packageManager && (
              <span className="text-[10px] bg-accent/10 text-accent px-1.5 py-0.5 rounded border border-accent/20">
                {project.overview.packageManager}
              </span>
            )}
            {project.overview.nodeVersion && (
              <span className="text-[10px] bg-success/10 text-success px-1.5 py-0.5 rounded border border-success/20">
                Node {project.overview.nodeVersion}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="px-6 border-b border-border flex gap-0">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === tab
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:text-foreground'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'Overview' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Orchestration Graph</h3>
              <p className="text-xs text-muted mb-3">
                How skills, agents, and hooks relate to each other
              </p>
              <OrchestrationGraph project={project} />
            </div>
          </div>
        )}

        {activeTab === 'Skills' && (
          <div className="space-y-8">
            {project.skills.length === 0 ? (
              <div className="text-center text-muted py-8">No skills configured</div>
            ) : (
              project.skills.map((skill) => (
                <div key={skill.slug}>
                  <div className="mb-3">
                    <h3 className="text-sm font-medium text-foreground">{skill.name}</h3>
                    <p className="text-xs text-muted mt-0.5">{skill.description}</p>
                    {skill.argumentHint && (
                      <p className="text-xs text-purple-400 mt-1">Usage: /{skill.slug} {skill.argumentHint}</p>
                    )}
                    {skill.referencedAgents.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] text-muted">Calls:</span>
                        {skill.referencedAgents.map((a) => (
                          <span key={a} className="text-[10px] bg-cyan-900/20 text-cyan-400 px-1.5 py-0.5 rounded">
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <SkillWorkflowDiagram skill={skill} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Agents' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Agent Capability Map</h3>
              <p className="text-xs text-muted mb-3">Agents and their allowed tools</p>
              <AgentCapabilityMap agents={project.agents} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-6">
              {project.agents.map((agent) => (
                <div key={agent.slug} className="bg-surface border border-border rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    {agent.color && (
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ background: AGENT_COLORS[agent.color] || '#8b949e' }}
                      />
                    )}
                    <h4 className="text-sm font-medium text-foreground">{agent.name}</h4>
                    {agent.model && <span className="text-[10px] text-muted bg-background px-1.5 py-0.5 rounded">{agent.model}</span>}
                  </div>
                  <p className="text-xs text-muted line-clamp-2">{agent.description}</p>
                  {agent.memory && <p className="text-[10px] text-muted mt-1">Memory: {agent.memory}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'Hooks' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Hook Flow</h3>
              <p className="text-xs text-muted mb-3">PreToolUse and PostToolUse hook pipeline</p>
              <HooksFlow hooks={project.hooks} />
            </div>
            <div className="space-y-2 mt-4">
              {project.hooks.map((hook, i) => (
                <div key={i} className="bg-surface border border-border rounded-lg p-3 flex items-center gap-3">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                      hook.event === 'PreToolUse'
                        ? 'bg-warning/15 text-warning'
                        : hook.event === 'PostToolUse'
                          ? 'bg-success/15 text-success'
                          : 'bg-accent/15 text-accent'
                    }`}
                  >
                    {hook.event}
                  </span>
                  <span className="text-xs text-foreground">{hook.description}</span>
                  <span className="text-[10px] text-muted ml-auto">on: {hook.matcher}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'Config' && project.globalConfig && (
          <div className="space-y-6">
            {/* Settings */}
            <div>
              <h3 className="text-sm font-medium text-foreground mb-3">Global Settings</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-surface border border-border rounded-lg p-4">
                  <div className="text-[10px] text-muted uppercase tracking-wider mb-1">Thinking</div>
                  <div className="text-sm text-foreground">
                    {project.globalConfig.alwaysThinkingEnabled ? 'Always On' : 'Default'}
                  </div>
                </div>
                {Object.entries(project.globalConfig.preferences).map(([key, val]) => (
                  <div key={key} className="bg-surface border border-border rounded-lg p-4">
                    <div className="text-[10px] text-muted uppercase tracking-wider mb-1">{key}</div>
                    <div className="text-sm text-foreground">{String(val)}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Plugins */}
            {project.globalConfig.plugins.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-3">Plugins</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {project.globalConfig.plugins.map((plugin, i) => (
                    <div key={i} className="bg-surface border border-border rounded-lg p-4 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-foreground">{plugin.name}</div>
                        {plugin.version && <div className="text-[10px] text-muted">v{plugin.version}</div>}
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded ${
                        plugin.scope === 'global' ? 'bg-accent/15 text-accent' : 'bg-purple-900/20 text-purple-400'
                      }`}>
                        {plugin.scope}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Teams */}
            {project.globalConfig.teams.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-3">Teams</h3>
                <div className="space-y-4">
                  {project.globalConfig.teams.map((team) => (
                    <div key={team.name} className="bg-surface border border-border rounded-lg p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="text-sm font-medium text-foreground">{team.name}</h4>
                          <p className="text-xs text-muted mt-0.5">{team.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] bg-accent/15 text-accent px-2 py-0.5 rounded">
                            {team.agents.length} agents
                          </span>
                          {team.createdAt && (
                            <span className="text-[10px] text-muted">
                              {new Date(team.createdAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Leader */}
                      <div className="mb-3 pb-3 border-b border-border">
                        {team.members.map((member, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs">
                            <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                            <span className="font-medium text-foreground">{member.name}</span>
                            <span className="text-[10px] bg-accent/10 text-accent px-1.5 py-0.5 rounded">{member.agentType}</span>
                            <span className="text-[10px] text-muted">{member.model.split('[')[0]}</span>
                          </div>
                        ))}
                      </div>

                      {/* Subagents */}
                      {team.agents.length > 0 && (
                        <div>
                          <p className="text-[10px] text-muted uppercase tracking-wider mb-2">Agents</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                            {team.agents
                              .filter((a) => a.name !== 'team-lead')
                              .map((agent) => (
                                <div key={agent.name} className="bg-background border border-border rounded-md p-3">
                                  <div className="flex items-center justify-between mb-1.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                                      <span className="text-xs font-medium text-foreground">{agent.name}</span>
                                    </div>
                                    <span className="text-[10px] text-muted">{agent.messageCount} msgs</span>
                                  </div>
                                  {agent.tasks.length > 0 && (
                                    <div className="space-y-1 mt-1">
                                      {agent.tasks.map((task, ti) => (
                                        <div key={ti} className="flex items-start gap-1.5 text-[10px]">
                                          <span className={`mt-0.5 shrink-0 ${
                                            task.status === 'completed' ? 'text-success' : 'text-warning'
                                          }`}>
                                            {task.status === 'completed' ? '✓' : '○'}
                                          </span>
                                          <span className="text-muted leading-tight">{task.subject}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {agent.lastActivity && (
                                    <p className="text-[10px] text-muted/60 mt-1.5">
                                      Last: {new Date(agent.lastActivity).toLocaleDateString()}
                                    </p>
                                  )}
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      {/* Team lead inbox summary */}
                      {team.agents.find((a) => a.name === 'team-lead') && (
                        <div className="mt-3 pt-2 border-t border-border">
                          <p className="text-[10px] text-muted">
                            Team lead: {team.agents.find((a) => a.name === 'team-lead')?.messageCount} messages exchanged
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MCP Servers */}
            {project.globalConfig.mcpServers.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-3">MCP Servers</h3>
                <div className="flex flex-wrap gap-2">
                  {project.globalConfig.mcpServers.map((server) => (
                    <span key={server} className="text-xs bg-surface border border-border px-3 py-1.5 rounded-lg text-foreground">
                      {server}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Memories */}
            {project.globalConfig.memories.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-3">Memories</h3>
                <p className="text-xs text-muted mb-3">Persistent memories from your sessions and agents</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {project.globalConfig.memories.map((memory, i) => (
                    <div key={i} className="bg-surface border border-border rounded-lg p-4">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="text-sm font-medium text-foreground">{memory.name}</h4>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                            memory.type === 'feedback' ? 'bg-warning/15 text-warning' :
                            memory.type === 'user' ? 'bg-accent/15 text-accent' :
                            memory.type === 'project' ? 'bg-purple-900/20 text-purple-400' :
                            'bg-muted/15 text-muted'
                          }`}>
                            {memory.type}
                          </span>
                          <span className="text-[10px] bg-surface text-muted px-1.5 py-0.5 rounded border border-border">
                            {memory.source === 'user' ? 'you' : memory.source}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-muted mb-1">{memory.description}</p>
                      <p className="text-xs text-foreground/70 leading-relaxed whitespace-pre-wrap line-clamp-4">
                        {memory.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const AGENT_COLORS: Record<string, string> = {
  pink: '#f472b6',
  cyan: '#22d3ee',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
};
