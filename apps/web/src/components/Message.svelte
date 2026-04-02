<script lang="ts">
  import { marked } from 'marked';
  import type { Message } from '$lib/utils';
  import { formatCost, formatTokens, getProviderColor } from '$lib/utils';

  interface Props {
    message: Message;
  }

  let { message }: Props = $props();

  let isUser = $derived(message.role === 'user');
  let renderedContent = $derived(marked.parse(message.content, { async: false }) as string);
</script>

<div class="message {message.role}" class:streaming={message.isStreaming}>
  <div class="message-avatar" style="background-color: {isUser ? '#6366f1' : getProviderColor(message.provider || '')}">
    {isUser ? '👤' : '🤖'}
  </div>

  <div class="message-content">
    <div class="message-header">
      <span class="role">{isUser ? 'You' : message.provider || 'Assistant'}</span>
      {#if message.model}
        <span class="model">{message.model}</span>
      {/if}
    </div>

    <div class="message-body">
      {@html renderedContent}
    </div>

    {#if message.cost !== undefined && message.tokens !== undefined}
      <div class="message-meta">
        <span class="cost">{formatCost(message.cost)}</span>
        <span class="tokens">{formatTokens(message.tokens)} tokens</span>
        <span class="time">{message.timestamp.toLocaleTimeString()}</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .message {
    display: flex;
    gap: 1rem;
    padding: 1.5rem;
    animation: fadeIn 0.3s ease;
  }

  @keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .message.user {
    background: rgba(99, 102, 241, 0.05);
  }

  .message.assistant {
    background: transparent;
  }

  .message-avatar {
    width: 2rem;
    height: 2rem;
    border-radius: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    flex-shrink: 0;
  }

  .message-content {
    flex: 1;
    min-width: 0;
  }

  .message-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .role {
    font-weight: 600;
    color: var(--text-primary);
  }

  .model {
    font-size: 0.75rem;
    color: var(--text-muted);
    background: var(--bg-tertiary);
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
  }

  .message-body {
    color: var(--text-primary);
    line-height: 1.6;
  }

  .message-body :global(p) {
    margin: 0.75rem 0;
  }

  .message-body :global(pre) {
    background: var(--bg-code);
    padding: 1rem;
    border-radius: 0.5rem;
    overflow-x: auto;
  }

  .message-body :global(code) {
    font-family: 'Fira Code', monospace;
    font-size: 0.875rem;
  }

  .message-meta {
    display: flex;
    gap: 1rem;
    margin-top: 0.75rem;
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .streaming .message-body::after {
    content: '▋';
    animation: blink 1s infinite;
  }

  @keyframes blink {
    0%, 50% { opacity: 1; }
    51%, 100% { opacity: 0; }
  }
</style>
