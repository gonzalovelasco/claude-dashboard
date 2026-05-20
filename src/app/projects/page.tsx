'use client';

import { useProjects } from '@/hooks/useProjects';
import { ProjectCard } from '@/components/projects/ProjectCard';

export default function ProjectsPage() {
  const { projects, isLoading, error } = useProjects();

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Projects</h2>
        <p className="text-sm text-muted mt-1">Discovered .claude/ configurations with agents, skills, and hooks</p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-surface border border-border rounded-lg p-4 animate-pulse">
              <div className="h-4 bg-border rounded w-1/3 mb-3" />
              <div className="h-3 bg-border rounded w-2/3 mb-2" />
              <div className="h-3 bg-border rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="text-center text-error py-12">Failed to load projects</div>
      ) : projects.length === 0 ? (
        <div className="text-center text-muted py-12">
          <p>No projects with .claude/ configurations found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {projects.map((project) => (
            <ProjectCard key={project.path} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
