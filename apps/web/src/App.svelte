<script lang="ts">
  import Dashboard from './routes/Dashboard.svelte';
  import Sidebar from './components/Sidebar.svelte';

  let currentRoute = 'dashboard';
</script>

<div class="app">
  <Sidebar bind:currentRoute />
  <main class="main">
    {#if currentRoute === 'dashboard'}
      <Dashboard />
    {:else if currentRoute === 'agents'}
      <div class="placeholder">
        <h2>Agent Management</h2>
        <p>Spawn and manage agent swarms</p>
      </div>
    {:else if currentRoute === 'providers'}
      <div class="placeholder">
        <h2>Provider Configuration</h2>
        <p>Manage LLM providers and API keys</p>
      </div>
    {:else if currentRoute === 'chat'}
      <div class="placeholder">
        <h2>Chat Interface</h2>
        <p>Direct chat with models</p>
      </div>
    {/if}
  </main>
</div>

<style>
  .app {
    display: flex;
    min-height: 100vh;
  }

  .main {
    flex: 1;
    padding: 2rem;
    margin-left: 280px;
  }

  .placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 60vh;
    color: var(--text-secondary);
  }

  .placeholder h2 {
    color: var(--text-primary);
    margin-bottom: 0.5rem;
  }
</style>
