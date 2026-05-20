'use client';

import useSWR from 'swr';
import type { SessionSummary } from '@/lib/types';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface SessionsResponse {
  sessions: SessionSummary[];
  total: number;
  projects: string[];
}

export function useSessions(options?: {
  search?: string;
  project?: string;
  filter?: 'live' | 'all' | 'favorites';
  limit?: number;
  offset?: number;
}) {
  const params = new URLSearchParams();
  if (options?.search) params.set('search', options.search);
  if (options?.project) params.set('project', options.project);
  if (options?.filter && options.filter !== 'all') params.set('filter', options.filter);
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.offset) params.set('offset', String(options.offset));

  const query = params.toString();
  const url = `/api/sessions${query ? `?${query}` : ''}`;

  const { data, error, isLoading, mutate } = useSWR<SessionsResponse>(url, fetcher, {
    refreshInterval: options?.filter === 'live' ? 10000 : 30000,
  });

  return {
    sessions: data?.sessions || [],
    total: data?.total || 0,
    projects: data?.projects || [],
    isLoading,
    error,
    refresh: mutate,
  };
}
