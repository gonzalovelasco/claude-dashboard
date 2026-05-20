'use client';

import Link from 'next/link';
import type { ProjectSummary } from '@/lib/types';

function shortenPath(p: string): string {
  const parts = p.split('/');
  if (parts.length <= 3) return p;
  return `.../${parts.slice(-3).join('/')}`;
}

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link href={`/projects/${encodeURIComponent(project.encodedPath)}`} className="block">
      <div className="bg-surface border border-border rounded-lg p-4 hover:bg-surface-hover hover:border-accent/30 transition-all cursor-pointer group">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="text-sm font-medium text-foreground group-hover:text-accent transition-colors">
            {project.name}
          </h3>
          <span className="text-[10px] text-muted shrink-0">{shortenPath(project.path)}</span>
        </div>

        {/* Description */}
        <p className="text-xs text-muted mb-3 line-clamp-2 leading-relaxed">
          {project.description}
        </p>

        {/* Technologies */}
        {project.technologies.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {project.technologies.map((tech) => (
              <span key={tech} className="text-[10px] bg-background text-foreground/70 px-1.5 py-0.5 rounded border border-border">
                {tech}
              </span>
            ))}
          </div>
        )}

        {/* Config counts */}
        <div className="flex items-center gap-2 text-xs">
          {project.agentCount > 0 && (
            <span className="bg-cyan-900/20 text-cyan-400 px-2 py-0.5 rounded">
              {project.agentCount} agent{project.agentCount !== 1 ? 's' : ''}
            </span>
          )}
          {project.skillCount > 0 && (
            <span className="bg-purple-900/20 text-purple-400 px-2 py-0.5 rounded">
              {project.skillCount} skill{project.skillCount !== 1 ? 's' : ''}
            </span>
          )}
          {project.hookCount > 0 && (
            <span className="bg-yellow-900/20 text-yellow-400 px-2 py-0.5 rounded">
              {project.hookCount} hook{project.hookCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
