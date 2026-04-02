/**
 * Memory utilities - Server-side memory management
 * Re-export from the main memory module
 */

export {
  MemoryService,
  EmbeddingService,
  createMemoryService,
  createEmbeddingService,
  type EnhancedMemory,
  type SemanticSearchOptions,
  type ConsolidationResult,
  type ImportanceMetrics,
  type MemoryServiceConfig,
  type EmbeddingConfig,
  type Embedding,
  type SearchResult
} from './memory/index';
