/**
 * ReasoningBank Types
 *
 * Type definitions for trajectory tracking, verdict judgment,
 * memory distillation, and pattern recognition.
 */

// ============================================================================
// Trajectory Types
// ============================================================================

/**
 * A single step in a reasoning trajectory
 */
export interface TrajectoryStep {
  /** Unique step identifier */
  stepId: string;

  /** Timestamp of the step */
  timestamp: number;

  /** Action taken */
  action: string;

  /** State before action (embedding) */
  stateBefore: Float32Array;

  /** State after action (embedding) */
  stateAfter: Float32Array;

  /** Reward/quality signal (0-1) */
  reward: number;

  /** Attention weights from model */
  attentionWeights?: Float32Array;

  /** Layer activations (optional) */
  layerActivations?: Float32Array[];

  /** Token usage for this step */
  tokensUsed?: number;

  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Complete reasoning trajectory
 */
export interface Trajectory {
  /** Unique trajectory identifier */
  trajectoryId: string;

  /** Task context/description */
  context: string;

  /** Domain classification */
  domain: 'code' | 'creative' | 'reasoning' | 'chat' | 'math' | 'general' | string;

  /** Sequence of steps */
  steps: TrajectoryStep[];

  /** Overall quality score (0-1) */
  qualityScore: number;

  /** Whether trajectory is complete */
  isComplete: boolean;

  /** Start timestamp */
  startTime: number;

  /** End timestamp (if complete) */
  endTime?: number;

  /** Verdict from judgment */
  verdict?: TrajectoryVerdict;

  /** Distilled memory (if processed) */
  distilledMemory?: DistilledMemory;

  /** Total tokens used */
  totalTokens?: number;

  /** Cache hits during execution */
  cacheHits?: number;

  /** Cache misses during execution */
  cacheMisses?: number;
}

// ============================================================================
// Verdict Types
// ============================================================================

/**
 * Verdict labels for trajectory judgment
 */
export type VerdictLabel = 'Success' | 'Failure' | 'Partial';

/**
 * Verdict from trajectory judgment
 */
export interface TrajectoryVerdict {
  /** Whether trajectory was successful */
  success: boolean;

  /** Verdict label */
  label: VerdictLabel;

  /** Confidence in the verdict (0-1) */
  confidence: number;

  /** Quality score (0-1) */
  score: number;

  /** Identified strengths */
  strengths: string[];

  /** Identified weaknesses */
  weaknesses: string[];

  /** Suggested improvements */
  improvements: string[];

  /** Relevance score for similar tasks */
  relevanceScore: number;

  /** Evidence for the verdict */
  evidence: string[];

  /** Reasoning for the verdict */
  reasoning: string;
}

/**
 * Judgment configuration
 */
export interface JudgmentConfig {
  /** Quality threshold for success */
  qualityThreshold: number;

  /** Minimum positive step ratio */
  minPositiveRatio: number;

  /** Reward threshold for positive steps */
  positiveRewardThreshold: number;

  /** Enable detailed analysis */
  detailedAnalysis: boolean;
}

// ============================================================================
// Memory Types
// ============================================================================

/**
 * Distilled memory from trajectory
 */
export interface DistilledMemory {
  /** Unique memory identifier */
  memoryId: string;

  /** Source trajectory ID */
  trajectoryId: string;

  /** Extracted strategy pattern */
  strategy: string;

  /** Key learnings */
  keyLearnings: string[];

  /** Embedding for similarity search */
  embedding: Float32Array;

  /** Quality score */
  quality: number;

  /** Usage count */
  usageCount: number;

  /** Last used timestamp */
  lastUsed: number;

  /** Creation timestamp */
  createdAt: number;

  /** Domain */
  domain: string;

  /** Whether memory has been consolidated */
  consolidated: boolean;
}

/**
 * Memory entry with metadata
 */
export interface MemoryEntry {
  memory: DistilledMemory;
  trajectory: Trajectory;
  verdict: TrajectoryVerdict;
}

// ============================================================================
// Pattern Types
// ============================================================================

/**
 * Pattern evolution record
 */
export interface PatternEvolution {
  /** When evolution occurred */
  timestamp: number;

  /** Type of evolution */
  type: 'improvement' | 'merge' | 'split' | 'prune';

  /** Previous quality */
  previousQuality: number;

  /** New quality */
  newQuality: number;

  /** Description of change */
  description: string;
}

/**
 * A learned pattern from experience
 */
export interface Pattern {
  /** Unique pattern identifier */
  patternId: string;

  /** Pattern name/description */
  name: string;

  /** Domain this pattern applies to */
  domain: string;

  /** Pattern embedding for similarity */
  embedding: Float32Array;

  /** Strategy this pattern represents */
  strategy: string;

  /** Success rate when applying this pattern */
  successRate: number;

  /** Number of times pattern was used */
  usageCount: number;

  /** Quality scores from applications */
  qualityHistory: number[];

  /** Evolution history */
  evolutionHistory: PatternEvolution[];

  /** Creation timestamp */
  createdAt: number;

  /** Last update timestamp */
  updatedAt: number;
}

/**
 * Pattern match result
 */
export interface PatternMatch {
  /** Matched pattern */
  pattern: Pattern;

  /** Similarity score (0-1) */
  similarity: number;

  /** Confidence in match */
  confidence: number;

  /** Retrieval latency in ms */
  latencyMs: number;
}

// ============================================================================
// Cache Types
// ============================================================================

/**
 * Cache entry for reasoning results
 */
export interface CacheEntry {
  /** Cache key */
  key: string;

  /** Cached value */
  value: unknown;

  /** Embedding for similarity matching */
  embedding: Float32Array;

  /** Creation timestamp */
  createdAt: number;

  /** Expiration timestamp */
  expiresAt: number;

  /** Access count */
  accessCount: number;

  /** Last access timestamp */
  lastAccessed: number;

  /** Hit count */
  hitCount: number;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  /** Total entries */
  totalEntries: number;

  /** Hit count */
  hits: number;

  /** Miss count */
  misses: number;

  /** Hit rate (0-1) */
  hitRate: number;

  /** Eviction count */
  evictions: number;

  /** Total memory usage (bytes) */
  memoryUsage: number;

  /** Average entry age (ms) */
  avgEntryAge: number;
}

// ============================================================================
// Configuration Types
// ============================================================================

/**
 * ReasoningBank configuration
 */
export interface ReasoningBankConfig {
  /** Maximum number of trajectories to store */
  maxTrajectories: number;

  /** Minimum quality threshold for distillation */
  distillationThreshold: number;

  /** Number of similar memories to retrieve */
  retrievalK: number;

  /** Diversity factor for MMR (0-1) */
  mmrLambda: number;

  /** Maximum age of patterns in days */
  maxPatternAgeDays: number;

  /** Similarity threshold for deduplication */
  dedupThreshold: number;

  /** Contradiction detection threshold */
  contradictionThreshold: number;

  /** Enable contradiction detection */
  enableContradictionDetection: boolean;

  /** Vector dimension for embeddings */
  vectorDimension: number;

  /** Enable caching */
  enableCache: boolean;

  /** Cache TTL in milliseconds */
  cacheTtl: number;

  /** Maximum cache size */
  maxCacheSize: number;

  /** Cache similarity threshold for hits */
  cacheSimilarityThreshold: number;

  /** Namespace for storage */
  namespace: string;

  /** Enable vector storage */
  enableVectorStorage: boolean;
}

/**
 * Retrieval result with diversity scoring
 */
export interface RetrievalResult {
  memory: DistilledMemory;
  relevanceScore: number;
  diversityScore: number;
  combinedScore: number;
}

/**
 * Consolidation result
 */
export interface ConsolidationResult {
  removedDuplicates: number;
  contradictionsDetected: number;
  prunedPatterns: number;
  mergedPatterns: number;
  durationMs: number;
}

// ============================================================================
// Event Types
// ============================================================================

/**
 * ReasoningBank event types
 */
export type ReasoningBankEvent =
  | { type: 'trajectory_started'; trajectoryId: string; context: string }
  | { type: 'trajectory_completed'; trajectoryId: string; qualityScore: number }
  | { type: 'trajectory_judged'; trajectoryId: string; verdict: VerdictLabel }
  | { type: 'memory_distilled'; memoryId: string; trajectoryId: string }
  | { type: 'pattern_matched'; patternId: string; similarity: number }
  | { type: 'pattern_evolved'; patternId: string; evolutionType: string }
  | { type: 'memory_consolidated'; memoriesCount: number }
  | { type: 'cache_hit'; key: string; similarity: number }
  | { type: 'cache_miss'; key: string }
  | { type: 'token_optimized'; originalTokens: number; savedTokens: number };

/**
 * Event listener type
 */
export type ReasoningBankEventListener = (event: ReasoningBankEvent) => void | Promise<void>;

// ============================================================================
// Statistics Types
// ============================================================================

/**
 * Token optimization statistics
 */
export interface TokenOptimizationStats {
  /** Total tokens processed */
  totalTokens: number;

  /** Tokens saved via retrieval */
  tokensSaved: number;

  /** Reduction percentage */
  reductionPercent: number;

  /** Cache hits */
  cacheHits: number;

  /** Cache hit rate */
  cacheHitRate: number;

  /** Retrieval count */
  retrievalCount: number;

  /** Average retrieval time */
  avgRetrievalTimeMs: number;
}

/**
 * ReasoningBank statistics
 */
export interface ReasoningBankStats {
  /** Trajectory statistics */
  trajectories: {
    total: number;
    completed: number;
    successful: number;
    failed: number;
    utilization: number;
  };

  /** Memory statistics */
  memories: {
    total: number;
    consolidated: number;
    byDomain: Record<string, number>;
  };

  /** Pattern statistics */
  patterns: {
    total: number;
    avgMatchTime: number;
    evolutionCount: number;
  };

  /** Cache statistics */
  cache: CacheStats;

  /** Token optimization */
  tokenOptimization: TokenOptimizationStats;

  /** Performance metrics */
  performance: {
    avgQualityScore: number;
    avgRetrievalTimeMs: number;
    avgDistillationTimeMs: number;
    avgJudgeTimeMs: number;
    avgConsolidationTimeMs: number;
  };
}

// ============================================================================
// Optimization Types
// ============================================================================

/**
 * Compact context for token optimization
 */
export interface CompactContext {
  /** Original context */
  original: string;

  /** Optimized context */
  optimized: string;

  /** Original token count */
  originalTokens: number;

  /** Optimized token count */
  optimizedTokens: number;

  /** Retrieved memories used */
  retrievedMemories: DistilledMemory[];

  /** Similarity scores */
  similarities: number[];
}
