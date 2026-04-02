/**
 * Quantization Module - Model Compression and Optimization
 *
 * Comprehensive quantization systems for memory reduction and efficient inference:
 * - Int8 Quantization (~4x memory reduction)
 * - Int4 Quantization (~8x memory reduction)
 * - Binary Quantization (~32x memory reduction)
 *
 * @module @mroute/core/quantization
 * @version 1.0.0
 */

// ============================================================================
// Type Exports (from existing types.ts)
// ============================================================================

export type {
  QuantizationType,
  QuantizationOptions,
  ScalarQuantizationOptions,
  BinaryQuantizationOptions,
  ProductQuantizationOptions,
  OptimizedProductQuantizationOptions,
  QuantizationStats,
  QuantizationResult,
  IQuantizer,
  CalibrationData,
  Codebook,
  QuantizedSearchResult,
  QuantizedSearchOptions,
  MixedPrecisionConfig,
  DynamicQuantizationConfig,
  BlockQuantizationConfig,
} from './types.js';

// ============================================================================
// Utility Exports (from existing utils.ts)
// ============================================================================

export {
  quantizeInt8,
  quantizeInt4,
  quantizeBinary,
  dequantizeInt8,
  dequantizeInt4,
  dequantizeBinary,
  computeQuantizationError,
  calculateCompressionRatio,
  calibrateQuantizationRange,
} from './utils.js';

// ============================================================================
// Constants
// ============================================================================

export const QUANTIZATION_VERSION = '1.0.0';

export const DEFAULT_RANK = 8;
export const MICRO_RANK = 2;
export const INPUT_DIM = 384;
export const OUTPUT_DIM = 384;
export const DEFAULT_ALPHA = 16;

export const COMPRESSION_RATIOS = {
  float32: 1,
  int8: 4,
  int4: 8,
  binary: 32,
} as const;

// ============================================================================
// Feature Detection
// ============================================================================

/**
 * Detect SIMD support for optimized quantization
 */
export function detectSIMDSupport(): {
  simd: boolean;
  avx2: boolean;
  avx512: boolean;
  neon: boolean;
} {
  // Node.js detection (would use native addons in production)
  const isNode = typeof process !== 'undefined' && process.versions?.node;

  // Default to conservative estimates
  return {
    simd: isNode ? true : false,
    avx2: false,
    avx512: false,
    neon: false,
  };
}

/**
 * Get optimal quantization strategy based on requirements
 */
export function getOptimalStrategy(options: {
  targetCompression?: number;
  maxLatencyMs?: number;
  requiredAccuracy?: number;
  memoryBudget?: number;
}): {
  type: 'int8' | 'int4' | 'binary' | 'pq';
  compressionRatio: number;
  estimatedLatency: number;
  estimatedAccuracy: number;
} {
  const { targetCompression = 4, maxLatencyMs = 10, requiredAccuracy = 0.95 } = options;

  if (targetCompression >= 32 && requiredAccuracy < 0.9) {
    return { type: 'binary', compressionRatio: 32, estimatedLatency: 1, estimatedAccuracy: 0.85 };
  }

  if (targetCompression >= 16) {
    return { type: 'pq', compressionRatio: targetCompression, estimatedLatency: 2, estimatedAccuracy: 0.92 };
  }

  if (targetCompression >= 8) {
    return { type: 'int4', compressionRatio: 8, estimatedLatency: 0.5, estimatedAccuracy: 0.94 };
  }

  return { type: 'int8', compressionRatio: 4, estimatedLatency: 0.2, estimatedAccuracy: 0.97 };
}
