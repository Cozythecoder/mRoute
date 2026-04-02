import { MRoute } from 'mroute'
import { ProviderManager } from '@mroute/core'
import { getDashboardStorage, type StoredProviderConfig } from '~/server/utils/storage'
import { getAllCLIStatuses, type ConnectionMode } from '../utils/provider-manager'
import type { ChatProviderOption } from '../../types/chat'

interface ProviderPayload extends ChatProviderOption {
  displayName: string
  lastChecked?: string
  connectionMode?: ConnectionMode
  capabilities: {
    supportsStreaming: boolean
    supportsToolCalling: boolean
    supportsVision: boolean
    supportsAudio: boolean
  }
}

declare global {
  var __mrouteWebApiRuntime:
    | Promise<{ client: MRoute; manager: ProviderManager }>
    | undefined
}

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI (GPT/Codex)',
  google: 'Google (Gemini)',
  cohere: 'Cohere',
  ollama: 'Ollama',
  local: 'Local',
  bedrock: 'AWS Bedrock',
  vertex: 'Vertex AI',
  custom: 'Custom Provider',
  cli: 'CLI Provider',
}

async function getRuntime(): Promise<{ client: MRoute; manager: ProviderManager }> {
  if (!globalThis.__mrouteWebApiRuntime) {
    globalThis.__mrouteWebApiRuntime = (async () => {
      const client = new MRoute()
      await client.initialize()

      return {
        client,
        manager: client.getManager(),
      }
    })().catch((error) => {
      globalThis.__mrouteWebApiRuntime = undefined
      throw error
    })
  }

  return globalThis.__mrouteWebApiRuntime
}

function getDisplayName(name: string, config?: StoredProviderConfig | null): string {
  return config?.displayName || PROVIDER_LABELS[name] || name
}

export default defineEventHandler(async () => {
  const storage = await getDashboardStorage()
  const storedConfigs = await storage.listProviderConfigs()
  const storedByName = new Map(storedConfigs.map((config) => [config.name, config]))
  const cliStatuses = await getAllCLIStatuses().catch(() => [])
  const checkedAt = new Date().toISOString()

  let liveProviders: ProviderPayload[] = []
  let runtimeError: string | undefined

  try {
    const { manager } = await getRuntime()

    liveProviders = await Promise.all(
      manager.getAllProviders().map(async (provider) => {
        const stored = storedByName.get(provider.name)
        const [health, status] = await Promise.all([
          provider.healthCheck().catch((error) => ({
            healthy: false,
            error: error instanceof Error ? error.message : String(error),
            latency: undefined,
            timestamp: new Date(),
          })),
          Promise.resolve(provider.getStatus()),
        ])

        return {
          name: provider.name,
          label: getDisplayName(provider.name, stored),
          displayName: getDisplayName(provider.name, stored),
          available: health.healthy && status.available,
          configured: true,
          enabled: stored?.enabled ?? true,
          healthStatus: health.healthy && status.available ? 'healthy' : 'unhealthy',
          latency: health.latency,
          error: health.error,
          lastChecked: health.timestamp.toISOString(),
          connectionMode: stored?.connectionMode,
          capabilities: {
            supportsStreaming: provider.capabilities.supportsStreaming,
            supportsToolCalling: provider.capabilities.supportsToolCalling,
            supportsVision: provider.capabilities.supportsVision,
            supportsAudio: provider.capabilities.supportsAudio,
          },
        } satisfies ProviderPayload
      }),
    )
  } catch (error) {
    runtimeError = error instanceof Error ? error.message : 'Failed to initialize mRoute runtime'
  }

  const liveByName = new Set(liveProviders.map((provider) => provider.name))
  const storedOnlyProviders = storedConfigs
    .filter((config) => !liveByName.has(config.name))
    .map((config) => ({
      name: config.name,
      label: getDisplayName(config.name, config),
      displayName: getDisplayName(config.name, config),
      available: false,
      configured: true,
      enabled: config.enabled,
      healthStatus: config.enabled ? 'unhealthy' : 'unknown',
      error: runtimeError || 'Provider is configured but not active in the current runtime',
      lastChecked: checkedAt,
      connectionMode: config.connectionMode,
      capabilities: config.capabilities,
    }) satisfies ProviderPayload)

  const providers = [...liveProviders, ...storedOnlyProviders].sort((left, right) =>
    left.displayName.localeCompare(right.displayName),
  )

  return {
    providers,
    count: providers.length,
    available: providers.filter((provider) => provider.available).length,
    configured: providers.filter((provider) => provider.configured).length,
    cliStatus: cliStatuses.map((status) => ({
      name: status.name,
      installed: status.installed,
      version: status.version,
      updateAvailable: status.updateAvailable,
      healthy: status.healthy,
    })),
    runtimeError,
  }
})
