'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navItems = [
  { href: '/', label: 'Sessions', icon: '💬' },
  { href: '/live', label: 'Live', icon: '⚡' },
  { href: '/projects', label: 'Projects', icon: '📁' },
  { href: '/activity', label: 'Activity', icon: '📊' },
  { href: '/security', label: 'Security', icon: '🛡️' },
  { href: '/recommendations', label: 'Recommend', icon: '✨' },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 bg-surface border-r border-border flex flex-col shrink-0">
      <div className="p-4 border-b border-border">
        <h1 className="text-lg font-bold text-foreground">Claude Dashboard</h1>
        <p className="text-xs text-muted mt-0.5">Session Viewer</p>
      </div>
      <nav className="flex-1 p-2">
        {navItems.map((item) => {
          const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
                isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground hover:bg-surface-hover'
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-border">
        <p className="text-xs text-muted">Reading from ~/.claude/</p>
      </div>
    </aside>
  );
}
