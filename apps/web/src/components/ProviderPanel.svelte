<script>
  import { createEventDispatcher } from 'svelte';

  export let apiUrl;
  export let selectedProvider;
  export let selectedModel;

  const dispatch = createEventDispatcher();

  let providers = [];
  let models = [];
  let loading = true;
  let error = null;

  $: loadData(apiUrl);

  async function loadData(url) {
    loading = true;
    error = null;

    try {
      const [providersRes, modelsRes] = await Promise.all([
        fetch(`${url}/v1/providers`),
        fetch(`${url}/v1/models`)
      ]);

      if (!providersRes.ok || !modelsRes.ok) {
        throw new Error('Failed to load data');
      }

      const providersData = await providersRes.json();
      const modelsData = await modelsRes.json();

      providers = providersData.data || [];
      models = modelsData.data || [];
    } catch (err) {
      error = err.message;
    } finally {
      loading = false;
    }
  }

  function selectProvider(provider) {
    dispatch('selectProvider', { provider });
  }

  function selectModel(model) {
    dispatch('selectModel', { model });
  }

  function getModelsForProvider(providerId) {
    return models.filter(m => m.id.startsWith(providerId + '/'));
  }
</script>

<div class="provider-panel">
  <h3>Providers</h3>

  {#if loading}
    <p class="loading">Loading...</p>
  {:else if error}
    <p class="error">{error}</p>
  {:else}
    <div class="providers-list">
      {#each providers as provider}
        <button
          class="provider-btn"
          class:active={selectedProvider === provider.id}
          class:available={provider.available}
          on:click={() => selectProvider(provider.id)}
        >
          <span class="provider-name">{provider.id}</span>
          <span class="provider-status" class:available={provider.available}>
            {provider.available ? '●' : '○'}
          </span>
        </button>
      {/each}
    </div>

    {#if selectedProvider}
      <div class="models-section">
        <h4>Models</h4>
        <div class="models-list">
          {#each getModelsForProvider(selectedProvider) as model}
            <button
              class="model-btn"
              class:active={selectedModel === model.id}
              on:click={() => selectModel(model.id)}
            >
              {model.id.split('/')[1]}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .provider-panel {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  h3 {
    font-size: 0.875rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #a1a1aa;
  }

  h4 {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #71717a;
    margin-top: 1rem;
  }

  .loading, .error {
    font-size: 0.875rem;
    color: #a1a1aa;
  }

  .error {
    color: #ef4444;
  }

  .providers-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .provider-btn {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem;
    background: transparent;
    border: 1px solid #27272a;
    border-radius: 0.375rem;
    color: #a1a1aa;
    cursor: pointer;
    transition: all 0.2s;
  }

  .provider-btn:hover {
    background: #27272a;
    color: #e4e4e7;
  }

  .provider-btn.active {
    background: #3f3f46;
    border-color: #6366f1;
    color: #fafafa;
  }

  .provider-btn.available {
    border-left: 3px solid #22c55e;
  }

  .provider-status {
    font-size: 0.5rem;
    color: #71717a;
  }

  .provider-status.available {
    color: #22c55e;
  }

  .models-section {
    margin-top: 1rem;
  }

  .models-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    max-height: 200px;
    overflow-y: auto;
  }

  .model-btn {
    padding: 0.5rem 0.75rem;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 0.375rem;
    color: #a1a1aa;
    text-align: left;
    cursor: pointer;
    font-size: 0.875rem;
    transition: all 0.2s;
  }

  .model-btn:hover {
    background: #27272a;
    color: #e4e4e7;
  }

  .model-btn.active {
    background: #6366f1;
    color: #fafafa;
  }
</style>