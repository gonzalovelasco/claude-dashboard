'use client';

import type { ConversationMessage, AssistantContentBlock } from '@/lib/types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ToolUseBlock } from './ToolUseBlock';
import { ThinkingBlock } from './ThinkingBlock';

function formatTime(timestamp: string): string {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderAssistantContent(content: AssistantContentBlock[]) {
  return content.map((block, i) => {
    if (block.type === 'text') {
      return <MarkdownRenderer key={i} content={block.text} />;
    }
    if (block.type === 'thinking') {
      return <ThinkingBlock key={i} content={block.thinking} />;
    }
    if (block.type === 'tool_use') {
      return <ToolUseBlock key={i} name={block.name} input={block.input} />;
    }
    if (block.type === 'tool_result') {
      return null;
    }
    return null;
  });
}

function ToolResultBubble({ message }: { message: ConversationMessage }) {
  const content = typeof message.content === 'string' ? message.content : '';
  const isError = content.startsWith('[Error:');

  return (
    <div className="flex justify-start mb-2">
      <div className="max-w-[85%] rounded px-3 py-1.5 bg-background border border-border/50">
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-medium uppercase tracking-wider ${
              isError ? 'text-error' : 'text-muted'
            }`}
          >
            Tool Result
          </span>
          <span className="text-[10px] text-muted">{formatTime(message.timestamp)}</span>
        </div>
        <p className="text-xs text-muted/80 leading-relaxed mt-0.5 font-mono truncate max-w-[600px]">
          {content}
        </p>
      </div>
    </div>
  );
}

export function MessageBubble({ message }: { message: ConversationMessage }) {
  // Tool results get a compact, muted display
  if (message.isToolResult) {
    return <ToolResultBubble message={message} />;
  }

  const isUser = message.type === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div
        className={`max-w-[85%] rounded-lg px-4 py-3 ${
          isUser ? 'bg-user-bg border border-blue-800/30' : 'bg-assistant-bg border border-border'
        }`}
      >
        <div className="flex items-center gap-2 mb-1">
          <span
            className={`text-[10px] font-medium uppercase tracking-wider ${isUser ? 'text-blue-400' : 'text-accent'}`}
          >
            {isUser ? 'You' : 'Claude'}
          </span>
          <span className="text-[10px] text-muted">{formatTime(message.timestamp)}</span>
          {message.isSidechain && (
            <span className="text-[10px] bg-warning/20 text-warning px-1.5 py-0.5 rounded">sidechain</span>
          )}
        </div>

        <div className="text-sm leading-relaxed prose prose-invert prose-sm max-w-none">
          {isUser ? (
            typeof message.content === 'string' ? (
              <MarkdownRenderer content={message.content} />
            ) : (
              <p className="text-muted italic">[Complex message]</p>
            )
          ) : Array.isArray(message.content) ? (
            renderAssistantContent(message.content as AssistantContentBlock[])
          ) : (
            <MarkdownRenderer content={String(message.content)} />
          )}
        </div>
      </div>
    </div>
  );
}
