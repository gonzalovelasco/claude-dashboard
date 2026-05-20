import { SessionList } from '@/components/sessions/SessionList';

export default function HomePage() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Sessions</h2>
        <p className="text-sm text-muted mt-1">Browse your Claude Code conversation history</p>
      </div>
      <SessionList />
    </div>
  );
}
