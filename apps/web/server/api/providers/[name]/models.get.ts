/**
 * GET /api/providers/:name/models - Fetch live models for one provider
 */

import { MRoute, type LLMProvider } from 'mroute'
import { ProviderManager } from '@mroute/core'
import { getDashboardStorage } from '~/server/utils/storage'
import { fetchProviderModels } from '../../../utils/provider-manager'

declare global {
  var __mrouteWebApiRuntime:
    | Promise<{ client: MRoute; manager: ProviderManager }>
    | undefined
}

function normalizeModelIds(rawModels: unknown[]): string[] {
  return rawModels
    .map((rawModel) => {
      if (typeof rawModel === 'string') {
        return rawModel
      }

      if (rawModel && typeof rawModel === 'object') {
        if ('id' in rawModel && typeof rawModel.id === 'string') {
          return rawModel.id
        }

        if ('model' in rawModel && typeof rawModel.model === 'string') {
          return rawModel.model
        }
      }

      return null
    })
    .filter((modelId): modelId is string => Boolean(modelId))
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

export default defineEventHandler(async (event) => {
  const method = getMethod(event)
  const providerName = getRouterParam(event, 'name') as LLMProvider | undefined

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
  }

  if (!providerName) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name required' })
  }

  const storage = await getDashboardStorage()
  const cachedModels = await storage.listModelCache(providerName)
  const cachedById = new Map(cachedModels.map((model) => [model.modelId, model]))

  try {
    let models: Array<{
      id: string
      modelId: string
      provider: string
      name: string
      description: string
      contextLength: number
      maxOutputTokens: number
      supportedFeatures: string[]
      pricing?: {
        promptCostPer1k: number
        completionCostPer1k: number
        currency: string
      }
      isFavorite?: boolean
      isDefault?: boolean
      lastUpdated: string
    }> = []

    const { manager } = await getRuntime()
    const provider = manager.getProvider(providerName)

    if (provider) {
      const modelIds = normalizeModelIds(await provider.listModels())
      models = await Promise.all(modelIds.map(async (modelId) => {
        const cached = cachedById.get(modelId)

        try {
          const info = await provider.getModelInfo(modelId as any)
          return {
            id: `${providerName}/${modelId}`,
            modelId,
            provider: providerName,
            name: info.name || modelId,
            description: info.description || '',
            contextLength: info.contextLength || 0,
            maxOutputTokens: info.maxOutputTokens || 0,
            supportedFeatures: info.supportedFeatures || [],
            pricing: info.pricing,
            isFavorite: cached?.isFavorite ?? false,
            isDefault: cached?.isDefault ?? false,
            lastUpdated: new Date().toISOString(),
          }
        } catch {
          return {
            id: `${providerName}/${modelId}`,
            modelId,
            provider: providerName,
            name: cached?.name || modelId,
            description: cached?.description || '',
            contextLength: cached?.contextLength || 0,
            maxOutputTokens: cached?.maxOutputTokens || 0,
            supportedFeatures: cached?.supportedFeatures || [],
            pricing: cached?.pricing,
            isFavorite: cached?.isFavorite ?? false,
            isDefault: cached?.isDefault ?? false,
            lastUpdated: new Date().toISOString(),
          }
        }
      }))
    } else {
      const fallback = await fetchProviderModels(providerName)
      if (fallback.error) {
        throw new Error(fallback.error)
      }

      models = fallback.models.map((model) => {
        const cached = cachedById.get(model.modelId)
        return {
          ...model,
          isFavorite: cached?.isFavorite ?? false,
          isDefault: cached?.isDefault ?? false,
          lastUpdated: new Date().toISOString(),
        }
      })
    }

    await storage.saveModelCache(models)

    return {
      provider: providerName,
      models,
      count: models.length,
      cached: false,
      lastUpdated: new Date().toISOString(),
    }
  } catch (error) {
    if (cachedModels.length > 0) {
      return {
        provider: providerName,
        models: cachedModels,
        count: cachedModels.length,
        cached: true,
        stale: true,
        lastUpdated: cachedModels.reduce(
          (latest, model) => (model.lastUpdated > latest ? model.lastUpdated : latest),
          cachedModels[0]?.lastUpdated || new Date().toISOString(),
        ),
        error: error instanceof Error ? error.message : String(error),
      }
    }

    throw createError({
      statusCode: 503,
      statusMessage: error instanceof Error ? error.message : 'Failed to list models',
    })
  }
})
