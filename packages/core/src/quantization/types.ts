/**
 * Quantization Types
 *
 * Type definitions for all quantization methods and configurations.
 *
 * @module @mroute/core/quantization/types
 */

// ============================================================================
// Core Quantization Types
// ============================================================================

/**
 * Supported quantization types
 */
export type QuantizationType = 'scalar' | 'binary' | 'pq' | 'opq' | 'int4' | 'int8';

/**
 * Base interface for all quantizers
 */
export interface IQuantizer {
  /** Quantization type */
  readonly type: QuantizationType;
  /** Original vector dimensions */
  readonly dimensions: number;

  /** Quantize a batch of vectors */
  quantize(vectors: number[][]): Uint8Array[] | Int8Array[];

  /** Dequantize back to float vectors (lossy) */
  dequantize(quantized: Uint8Array[] | Int8Array[]): number[][];

  /** Get compression ratio */
  getCompressionRatio(): number;

  /** Get memory reduction string (e.g., "4x") */
  getMemoryReduction(): string;
}

// ============================================================================
// Scalar Quantization Options
// ============================================================================

/**
 * Options for scalar quantization (Int8, Int4)
 */
export interface ScalarQuantizationOptions {
  /** Vector dimensions */
  dimensions: number;

  /** Minimum value for calibration (auto-computed if not provided) */
  minValue?: number;

  /** Maximum value for calibration (auto-computed if not provided) */
  maxValue?: number;

  /** Use symmetric quantization around zero */
  symmetric?: boolean;

  /** Number of bits for quantization (default: 8) */
  bits?: number;

  /** Per-channel quantization for tensors */
  perChannel?: boolean;

  /** Number of channels (for per-channel quantization) */
  numChannels?: number;
}

// ============================================================================
// Binary Quantization Options
// ============================================================================

/**
 * Options for binary quantization
 */
export interface BinaryQuantizationOptions {
  /** Vector dimensions */
  dimensions: number;

  /** Threshold for binarization (default: 0, use sign) */
  threshold?: number;

  /** Use learned thresholds per dimension */
  learnedThresholds?: number[];

  /** Enable two-stage search with reranking */
  enableReranking?: boolean;

  /** Number of candidates for reranking */
  rerankCandidates?: number;
}

// ============================================================================
// Product Quantization Options
// ============================================================================

/**
 * Options for product quantization
 */
export interface ProductQuantizationOptions {
  /** Vector dimensions */
  dimensions: number;

  /** Number of subvectors (M) - must divide dimensions evenly */
  numSubvectors: number;

  /** Number of centroids per subvector (K) - typically 256 */
  numCentroids: number;

  /** Maximum iterations for k-means training */
  maxIterations?: number;

  /** Convergence tolerance */
  tolerance?: number;

  /** Random seed for reproducibility */
  seed?: number;

  /** Use k-means++ initialization */
  useKMeansPP?: boolean;
}

/**
 * Options for optimized product quantization
 */
export interface OptimizedProductQuantizationOptions extends ProductQuantizationOptions {
  /** Number of OPQ iterations */
  opqIterations?: number;

  /** Learning rate for rotation optimization */
  learningRate?: number;
}

// ============================================================================
// Union Type for All Options
// ============================================================================

/**
 * General quantization options union type
 */
export type QuantizationOptions =
  | ScalarQuantizationOptions
  | BinaryQuantizationOptions
  | ProductQuantizationOptions
  | OptimizedProductQuantizationOptions;

// ============================================================================
// Statistics and Results
// ============================================================================

/**
 * Statistics from quantization operations
 */
export interface QuantizationStats {
  /** Compression ratio (original size / compressed size) */
  compressionRatio: number;

  /** Memory reduction string (e.g., "4x", "32x") */
  memoryReduction: string;

  /** Recall@10 for approximate search (0-1) */
  recallAt10: number;

  /** Search speedup compared to exact search */
  searchSpeedup: number;

  /** Mean squared error from quantization */
  mse?: number;

  /** Signal-to-noise ratio in dB */
  snr?: number;

  /** Training time in milliseconds */
  trainingTimeMs?: number;

  /** Quantization time per vector in microseconds */
  quantizationTimeUs?: number;
}

/**
 * Result from a quantization operation
 */
export interface QuantizationResult {
  /** Quantized data */
  data: Uint8Array[] | Int8Array[];

  /** Original dimensions */
  dimensions: number;

  /** Quantization type used */
  type: QuantizationType;

  /** Statistics */
  stats: QuantizationStats;

  /** Calibration data (for scalar quantization) */
  calibration?: {
    min: number;
    max: number;
    scale: number;
    zeroPoint: number;
  };

  /** Codebooks (for PQ/OPQ) */
  codebooks?: number[][][];
}

// ============================================================================
// Calibration and Codebook Types
// ============================================================================

/**
 * Calibration data for scalar quantization
 */
export interface CalibrationData {
  minValue: number;
  maxValue: number;
  scale: number;
  zeroPoint: number;
}

/**
 * Codebook for product quantization
 */
export interface Codebook {
  /** Centroids [numCentroids, subvectorDim] */
  centroids: number[][];

  /** Assignment counts for statistics */
  counts: number[];
}

// ============================================================================
// Search Types
// ============================================================================

/**
 * Search result from quantized vector search
 */
export interface QuantizedSearchResult {
  /** Result identifier */
  id: string;

  /** Distance/similarity score */
  distance: number;

  /** Rank in results */
  rank: number;

  /** Whether result is approximate */
  isApproximate: boolean;
}

/**
 * Search options for quantized vectors
 */
export interface QuantizedSearchOptions {
  /** Number of results to return */
  k: number;

  /** Distance metric */
  metric: 'euclidean' | 'cosine' | 'hamming' | 'dot';

  /** Enable reranking with exact distances */
  rerank?: boolean;

  /** Number of candidates for reranking */
  rerankCandidates?: number;

  /** Early termination threshold */
  earlyTerminationThreshold?: number;
}

// ============================================================================
// Advanced Quantization Types
// ============================================================================

/**
 * Mixed-precision quantization configuration
 */
export interface MixedPrecisionConfig {
  /** Layer-wise precision settings */
  layerPrecision: Map<string, number>;

  /** Sensitive layers that need higher precision */
  sensitiveLayers: string[];

  /** Default precision for unspecified layers */
  defaultPrecision: number;
}

/**
 * Dynamic quantization configuration
 */
export interface DynamicQuantizationConfig {
  /** Enable dynamic range adjustment */
  dynamicRange: boolean;

  /** Window size for range estimation */
  windowSize: number;

  /** Update frequency (in batches) */
  updateFrequency: number;
}

/**
 * Block-wise quantization for large tensors
 */
export interface BlockQuantizationConfig {
  /** Block size for quantization */
  blockSize: number;

  /** Number of blocks */
  numBlocks: number;

  /** Per-block scales */
  scales: Float32Array;

  /** Per-block zero points */
  zeroPoints: Int8Array;
}
