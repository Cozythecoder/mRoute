import {
  getFreeModels,
  getModels,
  pickBestModel,
  type CoreOptions,
  type GetModelsOptions,
  type NormalizedModel,
  type PickBestModelCriteria,
  type PickBestModelOptions
} from "@mroute/core";

export interface AdapterCapabilities {
  chat?: boolean;
  cli?: boolean;
  mcp?: boolean;
  rest?: boolean;
  browser?: boolean;
}

export interface AdapterMetadata {
  name: string;
  version: string;
  capabilities?: AdapterCapabilities;
}

export interface AdapterContext {
  metadata: AdapterMetadata;
  getModels(options?: GetModelsOptions): Promise<NormalizedModel[]>;
  getFreeModels(options?: GetModelsOptions): Promise<NormalizedModel[]>;
  pickModel(criteria?: PickBestModelCriteria, options?: PickBestModelOptions): Promise<NormalizedModel | undefined>;
  assertFreeModel(modelId: string, options?: GetModelsOptions): Promise<NormalizedModel>;
}

export interface AdapterFactoryOptions {
  metadata: AdapterMetadata;
  defaults?: CoreOptions;
}

function mergeOptions<T extends CoreOptions | GetModelsOptions | PickBestModelOptions>(
  defaults: CoreOptions | undefined,
  options: T | undefined
): T {
  return {
    ...(defaults ?? {}),
    ...(options ?? {}),
    requestHeaders: {
      ...(defaults?.requestHeaders ?? {}),
      ...(options?.requestHeaders ?? {})
    },
    cache: {
      ...(defaults?.cache ?? {}),
      ...(options?.cache ?? {})
    }
  } as T;
}

export async function assertFreeModelId(
  modelId: string,
  options: GetModelsOptions = {}
): Promise<NormalizedModel> {
  const freeModels = await getFreeModels(options);
  const match = freeModels.find((model) => model.id === modelId);

  if (!match) {
    throw new Error(`Model "${modelId}" is not classified as free by mRoute.`);
  }

  return match;
}

export function createAdapterContext(options: AdapterFactoryOptions): AdapterContext {
  return {
    metadata: options.metadata,
    getModels: (runtimeOptions) => getModels(mergeOptions(options.defaults, runtimeOptions)),
    getFreeModels: (runtimeOptions) => getFreeModels(mergeOptions(options.defaults, runtimeOptions)),
    pickModel: (criteria, runtimeOptions) =>
      pickBestModel(criteria, mergeOptions(options.defaults, runtimeOptions)),
    assertFreeModel: (modelId, runtimeOptions) =>
      assertFreeModelId(modelId, mergeOptions(options.defaults, runtimeOptions))
  };
}
