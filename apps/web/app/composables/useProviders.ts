/**
 * Provider management composable for Vue components
 */

import type { Ref } from 'vue';

export interface Provider {
  name: string;
  displayName: string;
  enabled: boolean;
  available: boolean;
  configured: boolean;
  healthStatus?: 'healthy' | 'unhealthy' | 'unknown';
  latency?: number;
  lastChecked?: string;
  error?: string;
  capabilities: {
    supportsStreaming: boolean;
    supportsToolCalling: boolean;
    supportsVision: boolean;
    supportsAudio: boolean;
  };
}

export interface ProviderModel {
  id: string;
  modelId: string;
  provider: string;
  name: string;
  description: string;
  contextLength: number;
  maxOutputTokens: number;
  supportedFeatures: string[];
  pricing?: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  };
  isFavorite?: boolean;
  isDefault?: boolean;
  lastUpdated?: string;
}

export interface ProviderConfig {
  apiKey?: string;
  apiUrl?: string;
  model?: string;
  enabled?: boolean;
  options?: Record<string, unknown>;
}

export interface TestResult {
  success: boolean;
  provider: string;
  latency: number;
  timestamp: string;
  status?: {
    available: boolean;
    currentLoad: number;
    activeRequests: number;
  };
  error?: string;
}

export interface ModelsResponse {
  provider: string;
  models: ProviderModel[];
  count: number;
  cached?: boolean;
  lastUpdated?: string;
  error?: string;
}

export function useProviders() {
  const providers = ref<Provider[]>([]) as Ref<Provider[]>;
  const loading = ref(false);
  const error = ref<string | null>(null);
  const modelCache = ref<Record<string, ModelsResponse>>({});

  const availableProviders = computed(() =>
    providers.value.filter((p: Provider) => p.available)
  );

  const configuredProviders = computed(() =>
    providers.value.filter((p: Provider) => p.configured)
  );

  async function fetchProviders(): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      const response = await $fetch<{ providers: Provider[] }>('/api/providers');
      providers.value = response.providers;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch providers';
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchModels(providerName: string, refresh = false): Promise<ModelsResponse> {
    const cacheKey = providerName;

    // Return cached data if available and not refreshing
    if (!refresh && modelCache.value[cacheKey]) {
      const cached = modelCache.value[cacheKey];
      // Check if cache is still fresh (less than 1 hour old)
      if (cached.lastUpdated) {
        const cacheAge = Date.now() - new Date(cached.lastUpdated).getTime();
        if (cacheAge < 60 * 60 * 1000) {
          return cached;
        }
      }
    }

    try {
      const response = await $fetch<ModelsResponse>(
        `/api/providers/${providerName}/models${refresh ? '?refresh=true' : ''}`
      );

      // Update cache
      modelCache.value[cacheKey] = response;

      return response;
    } catch (err) {
      console.error('Failed to fetch models:', err);
      throw err instanceof Error ? err : new Error('Failed to fetch models');
    }
  }

  async function fetchAllModels(filters?: {
    provider?: string;
    search?: string;
    feature?: string;
  }): Promise<{ models: ProviderModel[]; count: number; providers: string[] }> {
    const query = new URLSearchParams();
    if (filters?.provider) query.set('provider', filters.provider);
    if (filters?.search) query.set('search', filters.search);
    if (filters?.feature) query.set('feature', filters.feature);

    const queryString = query.toString();
    const url = `/api/models${queryString ? `?${queryString}` : ''}`;

    try {
      const response = await $fetch<{ models: ProviderModel[]; count: number; providers: string[] }>(url);
      return response;
    } catch (err) {
      console.error('Failed to fetch all models:', err);
      throw err instanceof Error ? err : new Error('Failed to fetch models');
    }
  }

  async function setFavoriteModel(
    providerName: string,
    modelId: string,
    isFavorite: boolean
  ): Promise<void> {
    try {
      await $fetch(`/api/providers/${providerName}/models/${modelId}/favorite`, {
        method: 'POST',
        body: { isFavorite },
      });

      // Update local cache
      const cacheKey = providerName;
      if (modelCache.value[cacheKey]) {
        const model = modelCache.value[cacheKey].models.find(m => m.modelId === modelId);
        if (model) {
          model.isFavorite = isFavorite;
        }
      }
    } catch (err) {
      console.error('Failed to set favorite:', err);
      throw err instanceof Error ? err : new Error('Failed to update favorite status');
    }
  }

  async function setDefaultModel(providerName: string, modelId: string): Promise<void> {
    try {
      await $fetch(`/api/providers/${providerName}/models/${modelId}/default`, {
        method: 'POST',
      });

      // Update local cache - clear previous default and set new one
      const cacheKey = providerName;
      if (modelCache.value[cacheKey]) {
        for (const model of modelCache.value[cacheKey].models) {
          model.isDefault = false;
        }
        const model = modelCache.value[cacheKey].models.find(m => m.modelId === modelId);
        if (model) {
          model.isDefault = true;
        }
      }
    } catch (err) {
      console.error('Failed to set default:', err);
      throw err instanceof Error ? err : new Error('Failed to set default model');
    }
  }

  async function testProvider(providerName: string): Promise<TestResult> {
    try {
      const result = await $fetch<TestResult>(`/api/providers/${providerName}/test`, {
        method: 'POST',
      });
      return result;
    } catch (err) {
      throw err instanceof Error ? err : new Error('Provider test failed');
    }
  }

  async function configureProvider(
    providerName: string,
    config: ProviderConfig
  ): Promise<{ success: boolean; test?: TestResult }> {
    try {
      const result = await $fetch<{ success: boolean; test?: TestResult }>(`/api/providers/${providerName}/config`, {
        method: 'POST',
        body: config,
      });
      return result;
    } catch (err) {
      throw err instanceof Error ? err : new Error('Failed to configure provider');
    }
  }

  async function removeProvider(providerName: string): Promise<{ success: boolean }> {
    try {
      const result = await $fetch<{ success: boolean }>(`/api/providers/${providerName}`, {
        method: 'DELETE',
      });
      // Clear model cache for this provider
      delete modelCache.value[providerName];
      return result;
    } catch (err) {
      throw err instanceof Error ? err : new Error('Failed to remove provider');
    }
  }

  function getProvider(name: string): Provider | undefined {
    return providers.value.find((p: Provider) => p.name === name);
  }

  function getCachedModels(providerName: string): ProviderModel[] {
    return modelCache.value[providerName]?.models || [];
  }

  function getDefaultModel(providerName: string): ProviderModel | undefined {
    const models = getCachedModels(providerName);
    return models.find(m => m.isDefault) || models[0];
  }

  function getProviderIcon(name: string): string {
    const icons: Record<string, string> = {
      anthropic: 'i-heroicons-sparkles',
      openai: 'i-heroicons-bolt',
      ollama: 'i-heroicons-server',
      bedrock: 'i-heroicons-cloud',
      vertex: 'i-heroicons-globe-alt',
      google: 'i-heroicons-globe-alt',
      cohere: 'i-heroicons-command-line',
      local: 'i-heroicons-computer-desktop',
      custom: 'i-heroicons-cog',
    };
    return icons[name] || 'i-heroicons-cpu-chip';
  }

  function getFeatureIcon(feature: string): string {
    const icons: Record<string, string> = {
      streaming: 'i-heroicons-signal',
      'tool-calling': 'i-heroicons-wrench',
      vision: 'i-heroicons-eye',
      audio: 'i-heroicons-speaker-wave',
      'system-messages': 'i-heroicons-chat-bubble-left-right',
    };
    return icons[feature] || 'i-heroicons-check';
  }

  return {
    // State
    providers,
    loading,
    error,
    modelCache,
    availableProviders,
    configuredProviders,

    // Actions
    fetchProviders,
    fetchModels,
    fetchAllModels,
    setFavoriteModel,
    setDefaultModel,
    testProvider,
    configureProvider,
    removeProvider,

    // Helpers
    getProvider,
    getCachedModels,
    getDefaultModel,
    getProviderIcon,
    getFeatureIcon,
  };
}
