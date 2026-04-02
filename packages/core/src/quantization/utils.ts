/**
 * Quantization Utilities
 *
 * Low-level quantization functions and mathematical utilities.
 *
 * @module @mroute/core/quantization/utils
 */

import type { CalibrationData } from './types.js';

// ============================================================================
// Vector Math Utilities
// ============================================================================

/**
 * Computes the Euclidean distance between two vectors.
 */
export function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const aVal = a[i]!;
    const bVal = b[i]!;
    const diff = aVal - bVal;
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Computes the squared Euclidean distance (faster, no sqrt).
 */
export function squaredEuclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const aVal = a[i]!;
    const bVal = b[i]!;
    const diff = aVal - bVal;
    sum += diff * diff;
  }
  return sum;
}

/**
 * Computes the dot product of two vectors.
 */
export function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i]! * b[i]!;
  }
  return sum;
}

/**
 * Computes cosine similarity between two vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = dot(a, b);
  const normA = Math.sqrt(dot(a, a));
  const normB = Math.sqrt(dot(b, b));

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dotProduct / (normA * normB);
}

/**
 * Computes the norm (magnitude) of a vector.
 */
export function norm(v: number[]): number {
  return Math.sqrt(dot(v, v));
}

/**
 * Normalizes a vector to unit length.
 */
export function normalize(v: number[]): number[] {
  const n = norm(v);
  if (n < 1e-10) return v.map(() => 0);
  return v.map(x => x / n);
}

// ============================================================================
// Matrix Operations
// ============================================================================

/**
 * Creates a zero-filled matrix.
 */
export function zerosMatrix(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => new Array(cols).fill(0));
}

/**
 * Creates an identity matrix.
 */
export function identityMatrix(n: number): number[][] {
  const result = zerosMatrix(n, n);
  for (let i = 0; i < n; i++) {
    result[i]![i] = 1;
  }
  return result;
}

/**
 * Matrix-vector multiplication.
 */
export function matVec(matrix: number[][], vec: number[]): number[] {
  return matrix.map(row => dot(row, vec));
}

/**
 * Matrix-matrix multiplication.
 */
export function matMul(a: number[][], b: number[][]): number[][] {
  const rows = a.length;
  const cols = b[0]!.length;
  const inner = b.length;

  const result = zerosMatrix(rows, cols);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      let sum = 0;
      for (let k = 0; k < inner; k++) {
        sum += a[i]![k]! * b[k]![j]!;
      }
      result[i]![j] = sum;
    }
  }
  return result;
}

/**
 * Matrix transpose.
 */
export function transpose(matrix: number[][]): number[][] {
  const rows = matrix.length;
  const cols = matrix[0]!.length;
  const result = zerosMatrix(cols, rows);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      result[j]![i] = matrix[i]![j]!;
    }
  }
  return result;
}

// ============================================================================
// Random Number Generation
// ============================================================================

/**
 * Simple seeded random number generator (Mulberry32).
 */
export function createRng(seed: number): () => number {
  return function() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul((t ^ (t >>> 7)), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller transform for Gaussian random numbers.
 */
export function gaussianRandom(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// ============================================================================
// Scalar Quantization Functions
// ============================================================================

/**
 * Quantize a vector to Int8.
 *
 * @param vector - Input float vector
 * @param min - Minimum value (for calibration)
 * @param max - Maximum value (for calibration)
 * @returns Int8Array of quantized values
 */
export function quantizeInt8(vector: number[], min: number, max: number): Int8Array {
  const range = max - min || 1;
  const qmin = -128;
  const qmax = 127;

  return new Int8Array(vector.map((v) => {
    const normalized = (v - min) / range;
    const quantized = Math.round(normalized * (qmax - qmin) + qmin);
    return Math.max(qmin, Math.min(qmax, quantized));
  }));
}

/**
 * Dequantize Int8 back to float.
 *
 * @param quantized - Int8Array of quantized values
 * @param min - Original minimum value
 * @param max - Original maximum value
 * @returns Float array of dequantized values
 */
export function dequantizeInt8(quantized: Int8Array, min: number, max: number): number[] {
  const range = max - min || 1;
  const qmin = -128;
  const qmax = 127;

  return Array.from(quantized).map((v) => {
    const normalized = (v - qmin) / (qmax - qmin);
    return normalized * range + min;
  });
}

/**
 * Quantize a vector to Int4 (packed into Uint8Array).
 *
 * @param vector - Input float vector
 * @param min - Minimum value (for calibration)
 * @param max - Maximum value (for calibration)
 * @returns Uint8Array with packed int4 values
 */
export function quantizeInt4(vector: number[], min: number, max: number): Uint8Array {
  const range = max - min || 1;

  // Pack two int4 values per byte
  const packedLength = Math.ceil(vector.length / 2);
  const packed = new Uint8Array(packedLength);

  for (let i = 0; i < vector.length; i += 2) {
    const v1 = Math.round(((vector[i]! - min) / range) * 15);
    const v2 = i + 1 < vector.length
      ? Math.round(((vector[i + 1]! - min) / range) * 15)
      : 0;
    packed[i / 2] = (Math.max(0, Math.min(15, v1)) << 4) |
                    Math.max(0, Math.min(15, v2));
  }

  return packed;
}

/**
 * Dequantize Int4 back to float.
 *
 * @param packed - Uint8Array with packed int4 values
 * @param length - Original vector length
 * @param min - Original minimum value
 * @param max - Original maximum value
 * @returns Float array of dequantized values
 */
export function dequantizeInt4(packed: Uint8Array, length: number, min: number, max: number): number[] {
  const range = max - min || 1;
  const result: number[] = [];

  for (let i = 0; i < packed.length; i++) {
    const packedVal = packed[i]!;
    const v1 = (packedVal >> 4) & 0x0f;
    const v2 = packedVal & 0x0f;

    result.push((v1 / 15) * range + min);
    if (result.length < length) {
      result.push((v2 / 15) * range + min);
    }
  }

  return result;
}

// ============================================================================
// Binary Quantization Functions
// ============================================================================

/**
 * Quantize a vector to binary (sign-based).
 *
 * @param vector - Input float vector
 * @param threshold - Threshold for binarization (default: 0)
 * @returns Uint8Array of packed bits
 */
export function quantizeBinary(vector: number[], threshold: number = 0): Uint8Array {
  const packedLength = Math.ceil(vector.length / 8);
  const packed = new Uint8Array(packedLength);

  for (let i = 0; i < vector.length; i++) {
    const val = vector[i]!;
    if (val > threshold) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = i % 8;
      packed[byteIndex]! |= (1 << bitIndex);
    }
  }

  return packed;
}

/**
 * Dequantize binary back to float (+1/-1).
 *
 * @param packed - Uint8Array of packed bits
 * @param length - Original vector length
 * @returns Float array of dequantized values
 */
export function dequantizeBinary(packed: Uint8Array, length: number): number[] {
  const result: number[] = [];

  for (let i = 0; i < length; i++) {
    const byteIndex = Math.floor(i / 8);
    const bitIndex = i % 8;
    const bit = (packed[byteIndex]! >> bitIndex) & 1;
    result.push(bit === 1 ? 1 : -1);
  }

  return result;
}

/**
 * Compute Hamming distance between two binary vectors.
 *
 * @param a - First binary vector
 * @param b - Second binary vector
 * @returns Hamming distance (number of differing bits)
 */
export function hammingDistance(a: Uint8Array, b: Uint8Array): number {
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    const xor = a[i]! ^ b[i]!;
    // Count bits using Brian Kernighan's algorithm
    let bits = xor;
    while (bits) {
      distance++;
      bits &= bits - 1;
    }
  }
  return distance;
}

// ============================================================================
// Calibration and Statistics
// ============================================================================

/**
 * Calibrate quantization range from sample data.
 *
 * @param samples - Sample vectors for calibration
 * @param symmetric - Use symmetric quantization
 * @returns Calibration data
 */
export function calibrateQuantizationRange(
  samples: number[][],
  symmetric: boolean = false
): CalibrationData {
  if (samples.length === 0) {
    throw new Error('Cannot calibrate with empty samples');
  }

  // Find min and max across all dimensions and samples
  let minValue = Infinity;
  let maxValue = -Infinity;

  for (const sample of samples) {
    for (let i = 0; i < sample.length; i++) {
      const val = sample[i]!;
      minValue = Math.min(minValue, val);
      maxValue = Math.max(maxValue, val);
    }
  }

  // Add small margin for numerical stability
  const range = maxValue - minValue;
  minValue -= range * 0.01;
  maxValue += range * 0.01;

  if (symmetric) {
    const absMax = Math.max(Math.abs(minValue), Math.abs(maxValue));
    return {
      minValue: -absMax,
      maxValue: absMax,
      scale: (2 * absMax) / 255,
      zeroPoint: 0,
    };
  } else {
    const scale = (maxValue - minValue) / 255;
    return {
      minValue,
      maxValue,
      scale,
      zeroPoint: Math.round(-128 - minValue / scale),
    };
  }
}

/**
 * Compute quantization error metrics.
 *
 * @param original - Original float vectors
 * @param quantized - Quantized then dequantized vectors
 * @returns Error metrics
 */
export function computeQuantizationError(
  original: number[][],
  quantized: number[][]
): {
  mse: number;
  rmse: number;
  snr: number;
  maxError: number;
} {
  if (original.length !== quantized.length) {
    throw new Error('Original and quantized must have same length');
  }

  let totalMse = 0;
  let signalPower = 0;
  let maxError = 0;
  let count = 0;

  for (let i = 0; i < original.length; i++) {
    const origRow = original[i]!;
    const quantRow = quantized[i]!;
    for (let j = 0; j < origRow.length; j++) {
      const origVal = origRow[j]!;
      const quantVal = quantRow[j]!;
      const error = origVal - quantVal;
      const errorSq = error * error;

      totalMse += errorSq;
      signalPower += origVal * origVal;
      maxError = Math.max(maxError, Math.abs(error));
      count++;
    }
  }

  const mse = totalMse / count;
  const rmse = Math.sqrt(mse);
  const snr = 10 * Math.log10(signalPower / totalMse);

  return { mse, rmse, snr, maxError };
}

/**
 * Calculate compression ratio.
 *
 * @param originalBytes - Original size in bytes
 * @param compressedBytes - Compressed size in bytes
 * @returns Compression ratio (original / compressed)
 */
export function calculateCompressionRatio(originalBytes: number, compressedBytes: number): number {
  if (compressedBytes === 0) return 1;
  return originalBytes / compressedBytes;
}

/**
 * Calculate recall@k for approximate search.
 *
 * @param exactResults - Results from exact search (sorted by relevance)
 * @param approximateResults - Results from approximate search
 * @param k - Number of top results to compare
 * @returns Recall@k value (0-1)
 */
export function calculateRecallAtK(
  exactResults: string[],
  approximateResults: string[],
  k: number
): number {
  const exactTopK = new Set(exactResults.slice(0, k));
  const approxTopK = approximateResults.slice(0, k);

  let matches = 0;
  for (const id of approxTopK) {
    if (exactTopK.has(id)) {
      matches++;
    }
  }

  return matches / k;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Pack bits into bytes (LSB first).
 *
 * @param bits - Array of bits (0 or 1)
 * @returns Uint8Array of packed bytes
 */
export function packBits(bits: number[]): Uint8Array {
  const packedLength = Math.ceil(bits.length / 8);
  const packed = new Uint8Array(packedLength);

  for (let i = 0; i < bits.length; i++) {
    if (bits[i]!) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = i % 8;
      packed[byteIndex]! |= (1 << bitIndex);
    }
  }

  return packed;
}

/**
 * Unpack bytes into bits.
 *
 * @param packed - Uint8Array of packed bytes
 * @param numBits - Number of bits to unpack
 * @returns Array of bits
 */
export function unpackBits(packed: Uint8Array, numBits: number): number[] {
  const bits: number[] = [];

  for (let i = 0; i < numBits; i++) {
    const byteIndex = Math.floor(i / 8);
    const bitIndex = i % 8;
    bits.push((packed[byteIndex]! >> bitIndex) & 1);
  }

  return bits;
}

/**
 * Convert Float32Array to number array.
 */
export function float32ToArray(arr: Float32Array): number[] {
  return Array.from(arr);
}

/**
 * Convert number array to Float32Array.
 */
export function arrayToFloat32(arr: number[]): Float32Array {
  return new Float32Array(arr);
}
