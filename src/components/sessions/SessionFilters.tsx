'use client';

type FilterMode = 'live' | 'all' | 'favorites';

interface SessionFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  project: string;
  onProjectChange: (value: string) => void;
  projects: string[];
  filter: FilterMode;
  onFilterChange: (value: FilterMode) => void;
}

function shortenPath(path: string): string {
  const parts = path.split('/');
  if (parts.length <= 3) return path;
  return `.../${parts.slice(-2).join('/')}`;
}

const FILTERS: { value: FilterMode; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'favorites', label: 'Favorites' },
  { value: 'all', label: 'All' },
];

export function SessionFilters({
  search,
  onSearchChange,
  project,
  onProjectChange,
  projects,
  filter,
  onFilterChange,
}: SessionFiltersProps) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="flex rounded-md border border-border overflow-hidden shrink-0">
        {FILTERS.map((f, i) => (
          <button
            key={f.value}
            onClick={() => onFilterChange(f.value)}
            className={`px-3 py-2 text-sm font-medium transition-colors ${
              i > 0 ? 'border-l border-border' : ''
            } ${filter === f.value ? 'bg-accent text-background' : 'bg-surface text-muted hover:text-foreground'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="relative flex-1 max-w-md">
        <input
          type="text"
          placeholder="Search sessions..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full bg-surface border border-border rounded-md px-3 py-2 text-sm text-foreground placeholder-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
        />
      </div>
      <select
        value={project}
        onChange={(e) => onProjectChange(e.target.value)}
        className="bg-surface border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent"
      >
        <option value="">All projects</option>
        {projects.map((p) => (
          <option key={p} value={p}>
            {shortenPath(p)}
          </option>
        ))}
      </select>
    </div>
  );
}
