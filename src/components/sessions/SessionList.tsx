'use client';

import { useState, useDeferredValue } from 'react';
import { useSessions } from '@/hooks/useSessions';
import { SessionCard } from './SessionCard';
import { SessionFilters } from './SessionFilters';

type FilterMode = 'live' | 'all' | 'favorites';

export function SessionList() {
  const [search, setSearch] = useState('');
  const [project, setProject] = useState('');
  const [filter, setFilter] = useState<FilterMode>('live');
  const deferredSearch = useDeferredValue(search);

  const { sessions, total, projects, isLoading, error, refresh } = useSessions({
    search: deferredSearch || undefined,
    project: project || undefined,
    filter,
    limit: 100,
  });

  if (error) {
    return (
      <div className="p-6 text-center text-error">
        <p>Failed to load sessions</p>
        <p className="text-xs text-muted mt-1">{String(error)}</p>
      </div>
    );
  }

  const filterLabel = filter === 'live' ? 'live' : filter === 'favorites' ? 'favorite' : '';

  return (
    <div>
      <SessionFilters
        search={search}
        onSearchChange={setSearch}
        project={project}
        onProjectChange={setProject}
        projects={projects}
        filter={filter}
        onFilterChange={setFilter}
      />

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
      ) : sessions.length === 0 ? (
        <div className="text-center text-muted py-12">
          {filter === 'live' ? (
            <>
              <p>No live sessions</p>
              <button
                onClick={() => setFilter('all')}
                className="mt-2 text-xs text-accent hover:text-accent-hover transition-colors"
              >
                Switch to All to browse history
              </button>
            </>
          ) : filter === 'favorites' ? (
            <>
              <p>No favorite sessions yet</p>
              <p className="text-xs mt-1">Star sessions to add them to favorites</p>
            </>
          ) : (
            <>
              <p>No sessions found</p>
              {search && <p className="text-xs mt-1">Try a different search term</p>}
            </>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs text-muted mb-3">
            {total} {filterLabel} session{total !== 1 ? 's' : ''}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {sessions.map((session) => (
              <SessionCard key={session.sessionId} session={session} onRenamed={() => refresh()} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
