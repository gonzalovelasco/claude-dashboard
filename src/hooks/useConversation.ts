'use client';

import useSWR from 'swr';
import type { SessionDetail } from '@/lib/types';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function useConversation(sessionId: string | null) {
  const { data, error, isLoading } = useSWR<SessionDetail>(
    sessionId ? `/api/sessions/${sessionId}` : null,
    fetcher
  );

  return {
    conversation: data || null,
    isLoading,
    error,
  };
}
