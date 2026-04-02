<script>
  export let apiUrl;
  export let selectedProvider;
  export let selectedModel;

  let messages = [];
  let input = '';
  let loading = false;
  let error = null;

  async function sendMessage() {
    if (!input.trim()) return;

    const userMessage = { role: 'user', content: input };
    messages = [...messages, userMessage];
    input = '';
    loading = true;
    error = null;

    try {
      const res = await fetch(`${apiUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel || `${selectedProvider}/default`,
          messages: messages.map(m => ({ role: m.role, content: m.content })),
          temperature: 0.7
        })
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      }

      const data = await res.json();
      const assistantMessage = data.choices?.[0]?.message;

      if (assistantMessage) {
        messages = [...messages, {
          role: 'assistant',
          content: assistantMessage.content,
          model: data.model,
          usage: data.usage
        }];
      }
    } catch (err) {
      error = err.message;
    } finally {
      loading = false;
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }
</script>

<div class="chat-panel">
  <div class="messages">
    {#if messages.length === 0}
      <div class="empty-state">
        <h2>Welcome to mRoute</h2>
        <p>Multi-provider LLM routing with direct API connections</p>
        {#if !selectedProvider}
          <p class="hint">Select a provider from the sidebar to start</p>
        {/if}
      </div>
    {:else}
      {#each messages as message, i}
        <div class="message" class:user={message.role === 'user'} class:assistant={message.role === 'assistant'}>
          <div class="message-header">
            <span class="role">{message.role}</span>
            {#if message.model}
              <span class="model">{message.model}</span>
            {/if}
            {#if message.usage}
              <span class="tokens">{message.usage.total_tokens} tokens</span>
            {/if}
          </div>
          <div class="message-content">{message.content}</div>
        </div>
      {/each}
    {/if}

    {#if loading}
      <div class="message assistant loading">
        <div class="typing-indicator">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    {/if}

    {#if error}
      <div class="error-message">
        Error: {error}
      </div>
    {/if}
  </div>

  <div class="input-area">
    <textarea
      bind:value={input}
      on:keydown={handleKeydown}
      placeholder={selectedProvider ? "Type a message..." : "Select a provider first"}
      disabled={!selectedProvider || loading}
      rows="3"
    />
    <button
      on:click={sendMessage}
      disabled={!input.trim() || !selectedProvider || loading}
      class="send-btn"
    >
      Send
    </button>
  </div>
</div>

<style>
  .chat-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 1rem;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    text-align: center;
    color: #71717a;
  }

  .empty-state h2 {
    font-size: 1.5rem;
    color: #fafafa;
    margin-bottom: 0.5rem;
  }

  .hint {
    margin-top: 1rem;
    color: #6366f1;
  }

  .message {
    margin-bottom: 1rem;
    max-width: 80%;
  }

  .message.user {
    margin-left: auto;
  }

  .message-header {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.25rem;
    font-size: 0.75rem;
  }

  .message.user .message-header {
    justify-content: flex-end;
  }

  .role {
    font-weight: 600;
    text-transform: capitalize;
    color: #a1a1aa;
  }

  .model, .tokens {
    color: #71717a;
  }

  .message-content {
    padding: 0.75rem 1rem;
    border-radius: 0.5rem;
    background: #18181b;
    white-space: pre-wrap;
    line-height: 1.5;
  }

  .message.user .message-content {
    background: #6366f1;
    color: #fafafa;
  }

  .loading {
    opacity: 0.7;
  }

  .typing-indicator {
    display: flex;
    gap: 0.25rem;
    padding: 0.75rem 1rem;
  }

  .typing-indicator span {
    width: 8px;
    height: 8px;
    background: #a1a1aa;
    border-radius: 50%;
    animation: bounce 1.4s infinite ease-in-out;
  }

  .typing-indicator span:nth-child(2) { animation-delay: 0.2s; }
  .typing-indicator span:nth-child(3) { animation-delay: 0.4s; }

  @keyframes bounce {
    0%, 80%, 100% { transform: scale(0); }
    40% { transform: scale(1); }
  }

  .error-message {
    padding: 0.75rem;
    background: #ef444422;
    border: 1px solid #ef4444;
    border-radius: 0.375rem;
    color: #ef4444;
    margin: 1rem;
  }

  .input-area {
    display: flex;
    gap: 0.5rem;
    padding: 1rem;
    border-top: 1px solid #27272a;
    background: #18181b;
  }

  textarea {
    flex: 1;
    padding: 0.75rem;
    background: #27272a;
    border: 1px solid #3f3f46;
    border-radius: 0.375rem;
    color: #e4e4e7;
    resize: none;
    font-family: inherit;
  }

  textarea:focus {
    outline: none;
    border-color: #6366f1;
  }

  textarea:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .send-btn {
    padding: 0.75rem 1.5rem;
    background: #6366f1;
    border: none;
    border-radius: 0.375rem;
    color: #fafafa;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }

  .send-btn:hover:not(:disabled) {
    background: #4f46e5;
  }

  .send-btn:disabled {
    background: #3f3f46;
    cursor: not-allowed;
  }
</style>