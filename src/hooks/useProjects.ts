'use client';

import useSWR from 'swr';
import type { ProjectSummary, ProjectConfig } from '@/lib/types';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function useProjects() {
  const { data, error, isLoading } = useSWR<{ projects: ProjectSummary[] }>('/api/projects', fetcher, {
    refreshInterval: 60000,
  });

  return {
    projects: data?.projects || [],
    isLoading,
    error,
  };
}

export function useProjectDetail(encodedPath: string | null) {
  const { data, error, isLoading } = useSWR<ProjectConfig>(
    encodedPath ? `/api/projects/${encodeURIComponent(encodedPath)}` : null,
    fetcher
  );

  return {
    project: data || null,
    isLoading,
    error,
  };
}
