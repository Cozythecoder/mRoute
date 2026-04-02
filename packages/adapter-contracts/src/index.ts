/**
 * Adapter Contracts - Legacy adapter support
 * @deprecated This package is deprecated. Use @mroute/core directly with ProviderManager.
 */

import type { NormalizedModel } from "@mroute/core";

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

/** @deprecated Use ProviderManager directly */
export interface AdapterContext {
  metadata: AdapterMetadata;
  listModels(): Promise<NormalizedModel[]>;
}

export interface AdapterFactoryOptions {
  metadata: AdapterMetadata;
}

/** @deprecated Adapter system is deprecated. Use ProviderManager directly */
export function createAdapterContext(options: AdapterFactoryOptions): AdapterContext {
  console.warn("Adapter system is deprecated. Use @mroute/core ProviderManager directly.");
  return {
    metadata: options.metadata,
    listModels: async () => [],
  };
}

/** @deprecated Use ProviderManager.listModels() directly */
export async function assertFreeModelId(
  modelId: string,
): Promise<NormalizedModel> {
  console.warn("assertFreeModelId is deprecated. Use ProviderManager.listModels() directly.");
  throw new Error("Free model checking is no longer supported. Use ProviderManager directly.");
}

// Re-export types from core for backwards compatibility
export type { NormalizedModel } from "@mroute/core";
