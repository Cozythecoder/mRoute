<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';

  let isConnected = $state(false);
  let providers = $state<{ name: string; available: boolean }[]>([]);

  onMount(async () => {
    try {
      const res = await fetch('http://localhost:8787/v1/providers');
      if (res.ok) {
        const data = await res.json();
        providers = data.data || [];
        isConnected = true;
      }
    } catch {
      isConnected = false;
    }
  });
</script>

<nav class="navbar">
  <div class="navbar-brand">
    <a href="/" class="logo">
      <span class="logo-icon">⚡</span>
      <span class="logo-text">mRoute</span>
    </a>
    <span class="version">v1.0</span>
  </div>

  <div class="navbar-links">
    <a href="/" class:active={$page.url.pathname === '/'}>
      Chat
    </a>
    <a href="/providers" class:active={$page.url.pathname === '/providers'}>
      Providers
    </a>
    <a href="/agents" class:active={$page.url.pathname === '/agents'}>
      Agents
    </a>
  </div>

  <div class="navbar-status">
    {#if isConnected}
      <span class="status connected">
        <span class="dot"></span>
        {providers.filter(p => p.available).length} providers
      </span>
    {:else}
      <span class="status disconnected">
        <span class="dot"></span>
        Disconnected
      </span>
    {/if}
  </div>
</nav>

<style>
  .navbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.75rem 1.5rem;
    background: var(--bg-secondary);
    border-bottom: 1px solid var(--border);
  }

  .navbar-brand {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .logo {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    text-decoration: none;
    color: var(--text-primary);
    font-weight: 600;
    font-size: 1.25rem;
  }

  .logo-icon {
    font-size: 1.5rem;
  }

  .version {
    font-size: 0.75rem;
    color: var(--text-muted);
    background: var(--bg-tertiary);
    padding: 0.25rem 0.5rem;
    border-radius: 0.25rem;
  }

  .navbar-links {
    display: flex;
    gap: 1.5rem;
  }

  .navbar-links a {
    text-decoration: none;
    color: var(--text-secondary);
    font-weight: 500;
    padding: 0.5rem 0;
    border-bottom: 2px solid transparent;
    transition: all 0.2s;
  }

  .navbar-links a:hover,
  .navbar-links a.active {
    color: var(--text-primary);
    border-bottom-color: var(--accent);
  }

  .navbar-status {
    font-size: 0.875rem;
  }

  .status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .connected .dot {
    background: #22c55e;
    animation: pulse 2s infinite;
  }

  .disconnected .dot {
    background: #ef4444;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }
</style>
