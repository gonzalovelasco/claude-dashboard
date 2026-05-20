'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ConversationView } from '@/components/conversation/ConversationView';

export default function SessionDetailPage() {
  const params = useParams();
  const sessionId = params.id as string;

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-3 border-b border-border flex items-center gap-3">
        <Link href="/" className="text-muted hover:text-foreground text-sm transition-colors">
          &larr; Back
        </Link>
        <span className="text-xs text-muted font-mono">{sessionId}</span>
      </div>
      <div className="flex-1 min-h-0">
        <ConversationView sessionId={sessionId} />
      </div>
    </div>
  );
}
