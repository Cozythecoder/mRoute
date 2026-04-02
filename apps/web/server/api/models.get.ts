import { MRoute } from 'mroute'
import { ProviderManager } from '@mroute/core'
import { getDashboardStorage } from '~/server/utils/storage'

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
  const query = getQuery(event)
  const providerFilter = typeof query.provider === 'string' ? query.provider : undefined
  const search = typeof query.search === 'string' ? query.search.toLowerCase() : ''
  const feature = typeof query.feature === 'string' ? query.feature : undefined

  const storage = await getDashboardStorage()
  const cachedModels = await storage.listModelCache(providerFilter)
  const cachedById = new Map(cachedModels.map((model) => [`${model.provider}/${model.modelId}`, model]))

  try {
    const { manager } = await getRuntime()
    const providers = manager
      .getAllProviders()
      .filter((provider) => !providerFilter || provider.name === providerFilter)

    const modelGroups = await Promise.all(
      providers.map(async (provider) => {
        const rawModels = await provider.listModels()
        const modelIds = normalizeModelIds(rawModels)

        return Promise.all(modelIds.map(async (modelId) => {
          const cacheKey = `${provider.name}/${modelId}`
          const cached = cachedById.get(cacheKey)

          try {
            const info = await provider.getModelInfo(modelId as any)
            return {
              id: cacheKey,
              modelId,
              provider: provider.name,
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
          } catch (error) {
            if (!cached) {
              throw error
            }

            return {
              ...cached,
              lastUpdated: new Date().toISOString(),
            }
          }
        }))
      }),
    )

    let models = modelGroups.flat()

    if (search) {
      models = models.filter((model) =>
        model.name.toLowerCase().includes(search)
        || model.description.toLowerCase().includes(search)
        || model.modelId.toLowerCase().includes(search),
      )
    }

    if (feature) {
      models = models.filter((model) => model.supportedFeatures.includes(feature))
    }

    models.sort((left, right) => {
      if (left.provider !== right.provider) {
        return left.provider.localeCompare(right.provider)
      }

      return left.name.localeCompare(right.name)
    })

    await storage.saveModelCache(models)

    return {
      models,
      count: models.length,
      providers: [...new Set(models.map((model) => model.provider))],
    }
  } catch (error) {
    if (cachedModels.length > 0) {
      let models = cachedModels

      if (search) {
        models = models.filter((model) =>
          model.name.toLowerCase().includes(search)
          || model.description.toLowerCase().includes(search)
          || model.modelId.toLowerCase().includes(search),
        )
      }

      if (feature) {
        models = models.filter((model) => model.supportedFeatures.includes(feature))
      }

      return {
        models,
        count: models.length,
        providers: [...new Set(models.map((model) => model.provider))],
        cached: true,
        stale: true,
        error: error instanceof Error ? error.message : 'Failed to fetch live models',
      }
    }

    throw createError({
      statusCode: 503,
      statusMessage: error instanceof Error ? error.message : 'Failed to list models',
    })
  }
})
