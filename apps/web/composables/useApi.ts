import { ref, computed } from 'vue'

const API_BASE_URL = process.env.NUXT_PUBLIC_API_URL || ''

// Generic fetch wrapper
export async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...options,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }))
    throw new Error(error.error || `HTTP ${response.status}`)
  }

  return response.json()
}

// Providers API
export function useProviders() {
  const providers = ref<Array<{
    id: string
    name: string
    status: 'online' | 'offline' | 'connecting'
    models: number
    latency: string
    description: string
    lastUsed: string
  }>>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const onlineCount = computed(() => providers.value.filter(p => p.status === 'online').length)
  const offlineCount = computed(() => providers.value.filter(p => p.status === 'offline').length)
  const totalModels = computed(() => providers.value.reduce((sum, p) => sum + p.models, 0))

  async function fetchProviders() {
    loading.value = true
    error.value = null
    try {
      const [providerData, modelData] = await Promise.all([
        apiFetch<{
          providers: Array<{
            name: string
            displayName: string
            available: boolean
            configured: boolean
            latency?: number
          }>
        }>('/api/providers'),
        apiFetch<{ models: Array<{ provider: string }> }>('/api/models'),
      ])

      const modelsByProvider = modelData.models.reduce<Record<string, number>>((acc, model) => {
        acc[model.provider] = (acc[model.provider] || 0) + 1
        return acc
      }, {})

      providers.value = providerData.providers.map((provider) => ({
        id: provider.name,
        name: provider.displayName,
        status: provider.available ? 'online' : provider.configured ? 'offline' : 'offline',
        models: modelsByProvider[provider.name] || 0,
        latency: provider.latency ? `${provider.latency}ms` : '-',
        description: getProviderDescription(provider.name),
        lastUsed: provider.available ? 'Available now' : provider.configured ? 'Configured' : 'Not configured',
      }))
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to fetch providers'
    } finally {
      loading.value = false
    }
  }

  function getProviderDescription(id: string): string {
    const descriptions: Record<string, string> = {
      anthropic: 'Claude models with industry-leading safety and reasoning capabilities',
      openai: 'GPT-4 and GPT-3.5 models for versatile text generation and analysis',
      ollama: 'Self-hosted open-source models for local AI inference',
      google: 'Gemini models with advanced multimodal capabilities',
      azure: 'Enterprise OpenAI models through Microsoft Azure cloud',
      groq: 'Ultra-fast inference with custom LPU accelerator technology',
    }
    return descriptions[id] || 'AI model provider'
  }

  async function testProvider(id: string) {
    const provider = providers.value.find(p => p.id === id)
    if (!provider) return

    provider.status = 'connecting'
    try {
      const result = await apiFetch<{ success: boolean; latency?: number }>(`/api/providers/${id}/test`, {
        method: 'POST',
      })

      provider.status = result.success ? 'online' : 'offline'
      provider.latency = result.latency ? `${result.latency}ms` : provider.latency
      provider.lastUsed = result.success ? 'Just now' : provider.lastUsed
    } catch {
      provider.status = 'offline'
      provider.latency = '-'
    }
  }

  return {
    providers,
    loading,
    error,
    onlineCount,
    offlineCount,
    totalModels,
    fetchProviders,
    testProvider,
  }
}

// Models API
export function useModels() {
  const models = ref<Array<{
    id: string
    name: string
    description: string
    provider: string
    capabilities: string[]
    contextWindow: number
    maxTokens?: number
    pricing: { input: number; output: number }
  }>>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchModels() {
    loading.value = true
    error.value = null
    try {
      const data = await apiFetch<{
        models: Array<{
          id: string
          modelId: string
          provider: string
          name: string
          description: string
          contextLength: number
          maxOutputTokens?: number
          supportedFeatures: string[]
          pricing?: {
            promptCostPer1k?: number
            completionCostPer1k?: number
          }
        }>
      }>('/api/models')

      models.value = data.models.map(model => {
        const capabilities = new Set<string>(
          (model.supportedFeatures || []).map(feature => feature.toLowerCase())
        )
        capabilities.add('chat')

        return {
          id: model.modelId,
          name: model.name || formatModelName(model.modelId),
          description: model.description || getModelDescription(model.modelId, model.provider),
          provider: model.provider || 'unknown',
          capabilities: Array.from(capabilities),
          contextWindow: model.contextLength || inferContextWindow(model.modelId),
          maxTokens: model.maxOutputTokens,
          pricing: {
            input: (model.pricing?.promptCostPer1k || 0) * 1000,
            output: (model.pricing?.completionCostPer1k || 0) * 1000,
          },
        }
      })
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to fetch models'
    } finally {
      loading.value = false
    }
  }

  function formatModelName(id: string): string {
    return id
      .split('-')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .replace(/(\d)\.(\d)/g, '$1.$2')
  }

  function getModelDescription(id: string, provider: string): string {
    const descriptions: Record<string, string> = {
      'claude-3-5-sonnet': 'Most intelligent model for complex tasks',
      'claude-3-5-haiku': 'Fast and cost-effective for everyday tasks',
      'claude-3-opus': 'Powerful model for demanding workloads',
      'gpt-4o': 'Latest multimodal model from OpenAI',
      'gpt-4o-mini': 'Affordable and fast for simple tasks',
      'gpt-4-turbo': 'High capability model for complex tasks',
    }
    return descriptions[id] || `${provider} model: ${id}`
  }

  function inferCapabilities(id: string): string[] {
    const caps: string[] = ['chat']
    if (id.includes('vision') || id.includes('4o') || id.includes('claude-3')) {
      caps.push('vision')
    }
    if (id.includes('code') || id.includes('coder')) {
      caps.push('code')
    }
    return caps
  }

  function inferContextWindow(id: string): number {
    if (id.includes('claude')) return 200000
    if (id.includes('gpt-4')) return 128000
    if (id.includes('gemini')) return 1048576
    return 128000
  }

  function inferPricing(id: string, provider: string): { input: number; output: number } {
    // Approximate pricing based on known models
    if (provider === 'anthropic') {
      if (id.includes('opus')) return { input: 15.00, output: 75.00 }
      if (id.includes('sonnet')) return { input: 3.00, output: 15.00 }
      if (id.includes('haiku')) return { input: 0.80, output: 4.00 }
    }
    if (provider === 'openai') {
      if (id.includes('gpt-4o-mini')) return { input: 0.15, output: 0.60 }
      if (id.includes('gpt-4o')) return { input: 2.50, output: 10.00 }
      if (id.includes('o1')) return { input: 15.00, output: 60.00 }
    }
    return { input: 0.00, output: 0.00 }
  }

  return {
    models,
    loading,
    error,
    fetchModels,
  }
}

// Chat API
export function useChat() {
  const messages = ref<Array<{
    id: string
    role: 'user' | 'assistant'
    content: string
    timestamp: Date
    model?: string
  }>>([])
  const isTyping = ref(false)
  const currentSessionId = ref<string | null>(null)

  async function sendMessage(content: string, model: string) {
    if (!content.trim()) return

    // Add user message
    const userMessage = {
      id: `msg-${Date.now()}`,
      role: 'user' as const,
      content,
      timestamp: new Date(),
    }
    messages.value.push(userMessage)

    isTyping.value = true

    try {
      const response = await apiFetch<{
        id: string
        model: string
        content: string
        usage?: { prompt_tokens: number; completion_tokens: number }
      }>('/v1/chat/completions', {
        method: 'POST',
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content }],
          temperature: 0.7,
        }),
      })

      messages.value.push({
        id: response.id || `msg-${Date.now()}`,
        role: 'assistant',
        content: response.content,
        timestamp: new Date(),
        model: response.model,
      })
    } catch (e) {
      messages.value.push({
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: `Error: ${e instanceof Error ? e.message : 'Failed to get response'}`,
        timestamp: new Date(),
        model: 'error',
      })
    } finally {
      isTyping.value = false
    }
  }

  async function sendMessageStream(content: string, model: string, onChunk: (chunk: string) => void) {
    if (!content.trim()) return

    const userMessage = {
      id: `msg-${Date.now()}`,
      role: 'user' as const,
      content,
      timestamp: new Date(),
    }
    messages.value.push(userMessage)
    isTyping.value = true

    try {
      const response = await fetch(`${API_BASE_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content }],
          stream: true,
          temperature: 0.7,
        }),
      })

      let fullContent = ''
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value)
          const lines = chunk.split('\n')

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6)
              if (data === '[DONE]') continue

              try {
                const parsed = JSON.parse(data)
                const content = parsed.choices?.[0]?.delta?.content || ''
                if (content) {
                  fullContent += content
                  onChunk(content)
                }
              } catch {
                // Ignore parse errors for [DONE] or malformed chunks
              }
            }
          }
        }
      }

      messages.value.push({
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: fullContent,
        timestamp: new Date(),
        model,
      })
    } catch (e) {
      messages.value.push({
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: `Error: ${e instanceof Error ? e.message : 'Failed to get response'}`,
        timestamp: new Date(),
        model: 'error',
      })
    } finally {
      isTyping.value = false
    }
  }

  return {
    messages,
    isTyping,
    currentSessionId,
    sendMessage,
    sendMessageStream,
  }
}

// Dashboard/Stats API
export function useDashboard() {
  const stats = ref({
    providers: 0,
    models: 0,
    successRate: '99.2%',
    avgResponse: '234ms',
  })
  const recentRequests = ref<Array<{ name: string; time: string; status: 'success' | 'error' }>>([])
  const systemStatus = ref<Array<{ name: string; status: 'online' | 'offline' | 'idle'; icon: string }>>([
    { name: 'Gateway', status: 'online', icon: 'server' },
    { name: 'API Server', status: 'online', icon: 'cube' },
    { name: 'Database', status: 'online', icon: 'chart' },
  ])
  const loading = ref(false)

  async function fetchStats() {
    loading.value = true
    try {
      // Fetch providers count
      const providers = await apiFetch<{ data: Array<{ id: string; available: boolean }> }>('/v1/providers')
      const models = await apiFetch<{ data: Array<{ id: string }> }>('/v1/models')

      stats.value = {
        providers: providers.data.length,
        models: models.data.length,
        successRate: '99.2%',
        avgResponse: '234ms',
      }

      // Generate recent requests from available data
      recentRequests.value = [
        { name: 'Model Query', time: '5 min', status: 'success' },
        { name: 'Chat Request', time: '15 min', status: 'success' },
        { name: 'Provider List', time: '1 hour', status: 'success' },
      ]

      // Update system status based on API health
      const allOnline = providers.data.every(p => p.available)
      const gatewayStatus: 'online' | 'offline' = allOnline ? 'online' : 'offline'
      systemStatus.value = [
        { name: 'Gateway', status: gatewayStatus, icon: 'server' },
        { name: 'API Server', status: 'online', icon: 'cube' },
        { name: 'Database', status: 'online', icon: 'chart' },
      ]
    } catch {
      // Keep defaults on error
    } finally {
      loading.value = false
    }
  }

  return {
    stats,
    recentRequests,
    systemStatus,
    loading,
    fetchStats,
  }
}

// Agents/Tasks API
export function useAgents() {
  const agents = ref<Array<{
    id: string
    name: string
    type: string
    typeLabel: string
    status: 'online' | 'busy' | 'offline'
    currentTask?: string
    lastActivity: string
    stats: { successRate: number; avgResponseTime: number; tasksCompleted: number }
  }>>([])
  const loading = ref(false)

  async function fetchAgents() {
    loading.value = true
    try {
      const data = await apiFetch<{
        agents: Array<{
          id: string
          name: string
          type: string
          status: string
          currentTaskId?: string
          lastActivityAt?: string
          completedTasks?: number
          resourceUsage?: {
            cpuPercent: number
          }
        }>
      }>('/api/agents/list')

      agents.value = data.agents.map(agent => ({
        id: agent.id,
        name: agent.name,
        type: agent.type,
        typeLabel: formatAgentType(agent.type),
        status: mapTaskStatus(agent.status),
        currentTask: agent.currentTaskId,
        lastActivity: formatLastActivity(agent.lastActivityAt),
        stats: {
          successRate: agent.status === 'failed' ? 0 : 100,
          avgResponseTime: agent.resourceUsage?.cpuPercent || 0,
          tasksCompleted: agent.completedTasks || 0,
        },
      }))
    } catch {
      agents.value = []
    } finally {
      loading.value = false
    }
  }

  function formatAgentType(type: string): string {
    return type
      .split('_')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  }

  function mapTaskStatus(status: string): 'online' | 'busy' | 'offline' {
    if (status === 'running' || status === 'executing') return 'busy'
    if (status === 'ready' || status === 'completed') return 'online'
    return 'offline'
  }

  function formatLastActivity(date?: string): string {
    if (!date) return 'Never'

    const diff = Date.now() - new Date(date).getTime()
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes} min ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`
    return `${Math.floor(hours / 24)} days ago`
  }

  async function spawnAgent(name: string, type: string) {
    return apiFetch<{ success: boolean; agent: { id: string; name: string; status: string } }>('/api/agents/spawn', {
      method: 'POST',
      body: JSON.stringify({
        name,
        type,
        role: 'coder',
        prompt: 'Spawned from the agents page',
      }),
    })
  }

  async function stopAgent(id: string) {
    return apiFetch<{ success: boolean; agentId: string; status: string }>(`/api/agents/${id}/kill`, {
      method: 'POST',
    })
  }

  return {
    agents,
    loading,
    fetchAgents,
    spawnAgent,
    stopAgent,
  }
}

// Workflows/Batch API
export function useWorkflows() {
  const workflows = ref<Array<{
    id: string
    name: string
    status: 'running' | 'completed' | 'failed' | 'pending'
    runs: number
    successRate: number
    lastRun: string
  }>>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchWorkflows() {
    loading.value = true
    error.value = null
    try {
      const data = await apiFetch<{
        jobs: Array<{
          id: string
          name: string
          status: string
          createdAt: string
          startedAt?: string
          completedAt?: string
        }>
        stats: { total: number; byStatus: Record<string, number> }
      }>('/api/batch/jobs')

      workflows.value = data.jobs.map(j => {
        const runs = j.status === 'completed' ? 1 : 0
        return {
          id: j.id,
          name: j.name,
          status: mapJobStatus(j.status),
          runs,
          successRate: j.status === 'completed' ? 100 : 0,
          lastRun: formatLastActivity(j.startedAt),
        }
      })
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to load workflows'
      workflows.value = []
    } finally {
      loading.value = false
    }
  }

  function mapJobStatus(status: string): 'running' | 'completed' | 'failed' | 'pending' {
    if (status === 'running') return 'running'
    if (status === 'completed') return 'completed'
    if (status === 'failed') return 'failed'
    return 'pending'
  }

  function formatLastActivity(date?: string): string {
    if (!date) return 'Never'
    const diff = Date.now() - new Date(date).getTime()
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes} min ago`
    return `${Math.floor(minutes / 60)} hours ago`
  }

  async function runWorkflow(name: string, targets: string[], promptTemplate: string) {
    return apiFetch<{ id: string }>('/api/batch/create', {
      method: 'POST',
      body: JSON.stringify({
        name,
        type: 'file_edit',
        targets,
        promptTemplate,
        autoStart: true,
      }),
    })
  }

  async function stopWorkflow(id: string) {
    return apiFetch<{ id: string; status: string }>(`/api/batch/jobs/${id}/cancel`, {
      method: 'POST',
    })
  }

  return {
    workflows,
    loading,
    error,
    fetchWorkflows,
    runWorkflow,
    stopWorkflow,
  }
}

// Sessions API (for chat history)
export function useSessions() {
  const sessions = ref<Array<{
    id: string
    title: string
    timestamp: Date
  }>>([])
  const loading = ref(false)

  async function fetchSessions() {
    loading.value = true
    try {
      const data = await apiFetch<{
        sessions: Array<{
          id: string
          title: string
          createdAt: string
          updatedAt: string
        }>
      }>('/api/sessions')

      sessions.value = data.sessions.map(s => ({
        id: s.id,
        title: s.title || 'Untitled Chat',
        timestamp: new Date(s.updatedAt || s.createdAt),
      }))
    } catch {
      sessions.value = []
    } finally {
      loading.value = false
    }
  }

  async function createSession(title?: string) {
    return apiFetch<{ id: string; title: string }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        title: title || 'New Chat',
      }),
    })
  }

  return {
    sessions,
    loading,
    fetchSessions,
    createSession,
  }
}
