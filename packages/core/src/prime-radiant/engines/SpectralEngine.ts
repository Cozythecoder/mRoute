/**
 * Spectral Engine - Stability Analysis
 *
 * Implements spectral graph theory analysis for system stability.
 * Uses eigenvalue decomposition of the Laplacian matrix to detect
 * clustering, connectivity, and stability issues in multi-agent systems.
 *
 * Mathematical basis: Spectral graph theory connects graph structure
 * to eigenvalues of the Laplacian matrix. The spectral gap (difference
 * between first and second eigenvalues) determines convergence rates
 * of random walks and consensus algorithms.
 */

import type {
  ISpectralEngine,
  SpectralResult,
  SpectralGap,
  LaplacianMatrix,
} from '../types.js';

/**
 * SpectralEngine - Mathematical stability analysis via eigenvalue decomposition
 */
export class SpectralEngine implements ISpectralEngine {
  private readonly stabilityThreshold: number;
  private readonly maxMatrixSize: number;
  private readonly tolerance: number;

  constructor(config?: { stabilityThreshold?: number; maxMatrixSize?: number; tolerance?: number }) {
    this.stabilityThreshold = config?.stabilityThreshold ?? 0.1;
    this.maxMatrixSize = config?.maxMatrixSize ?? 1000;
    this.tolerance = config?.tolerance ?? 1e-6;
  }

  /**
   * Analyze stability of a system represented as adjacency matrix
   *
   * Algorithm:
   * 1. Build Laplacian L = D - A where D is degree matrix, A is adjacency
   * 2. Compute eigenvalues of L
   * 3. Spectral gap = λ₂ - λ₁ (Fiedler value)
   * 4. Stability index derived from eigenvalue distribution
   *
   * @param matrix - Adjacency matrix (2D array)
   * @returns SpectralResult with stability metrics
   */
  async analyzeStability(matrix: number[][]): Promise<SpectralResult> {
    const n = matrix.length;

    if (n === 0) {
      return {
        stable: true,
        eigenvalues: [],
        spectralGap: 1,
        stabilityIndex: 1,
      };
    }

    if (n > this.maxMatrixSize) {
      throw new Error(`Matrix size ${n} exceeds maximum ${this.maxMatrixSize}`);
    }

    // Flatten matrix for computation
    const flat = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        flat[i * n + j] = matrix[i]?.[j] ?? 0;
      }
    }

    // Build Laplacian from adjacency
    const laplacian = this.buildLaplacianInternal(flat, n);

    // Compute eigenvalues
    const eigenvalues = await this.computeEigenvalues(laplacian);

    // Calculate metrics
    const spectralGap = this.computeSpectralGap(eigenvalues);
    const stabilityIndex = this.computeStabilityIndex(eigenvalues);
    const fiedlerValue = eigenvalues.length >= 2 ? eigenvalues[eigenvalues.length - 2] : 0;
    const algebraicConnectivity = eigenvalues.length >= 2 ? eigenvalues[1] : 0;

    return {
      stable: spectralGap > this.stabilityThreshold,
      eigenvalues,
      spectralGap,
      stabilityIndex,
      fiedlerValue,
      algebraicConnectivity,
    };
  }

  /**
   * Compute eigenvalues of a symmetric matrix using power iteration with deflation
   *
   * Power iteration: repeatedly applies matrix to vector to find dominant eigenvalue
   * Deflation: subtract out found eigenvector to find next eigenvalue
   *
   * @param matrix - Square matrix (2D array or flattened Float32Array)
   * @returns Sorted eigenvalues (descending for Laplacian: largest first)
   */
  async computeEigenvalues(matrix: number[][] | Float32Array): Promise<number[]> {
    let flat: Float32Array;
    let n: number;

    if (matrix instanceof Float32Array) {
      flat = matrix;
      n = Math.floor(Math.sqrt(matrix.length));
      if (n * n !== matrix.length) {
        throw new Error('Matrix must be square');
      }
    } else {
      n = matrix.length;
      flat = new Float32Array(n * n);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          flat[i * n + j] = matrix[i]?.[j] ?? 0;
        }
      }
    }

    if (n === 0) return [];
    if (n === 1) return [flat[0] ?? 0];

    // Power iteration with deflation for top k eigenvalues
    return this.computeEigenvaluesPowerIteration(flat, n);
  }

  /**
   * Compute spectral gap (difference between consecutive eigenvalues)
   * For Laplacian: gap between λ₁ and λ₂ determines mixing time
   *
   * @param eigenvalues - Array of eigenvalues
   * @returns Spectral gap value
   */
  computeSpectralGap(eigenvalues: number[]): number {
    if (eigenvalues.length < 2) {
      return 1; // Trivially stable
    }

    const sorted = [...eigenvalues].sort((a, b) => b - a);
    let maxGap = 0;

    for (let i = 0; i < sorted.length - 1; i++) {
      const current = sorted[i];
      const next = sorted[i + 1];
      if (current === undefined || next === undefined) continue;
      const gap = Math.abs(current - next);
      maxGap = Math.max(maxGap, gap);
    }

    return maxGap;
  }

  /**
   * Compute stability index from eigenvalue distribution
   *
   * The stability index combines:
   * - Spectral gap (larger = more stable)
   * - Negative eigenvalue penalty (instability indicator)
   * - Eigenvalue concentration (clustered = more stable)
   *
   * @param eigenvalues - Array of eigenvalues
   * @returns Stability index [0, 1]
   */
  computeStabilityIndex(eigenvalues: number[]): number {
    if (eigenvalues.length === 0) return 1;

    const sorted = [...eigenvalues].sort((a, b) => b - a);
    const spectralGap = this.computeSpectralGap(sorted);
    const maxEig = Math.abs(sorted[0] ?? 0);

    if (maxEig === 0) return 1;

    // Gap ratio normalized by max eigenvalue
    const gapRatio = spectralGap / maxEig;

    // Negative eigenvalue penalty (Laplacian should have non-negative eigenvalues)
    const negativeCount = sorted.filter((e) => e < -this.tolerance).length;
    const negativePenalty = negativeCount / eigenvalues.length;

    // Eigenvalue variance (lower variance = more stable structure)
    const mean = eigenvalues.reduce((a, b) => a + b, 0) / eigenvalues.length;
    const variance = eigenvalues.reduce((sum, e) => sum + (e - mean) ** 2, 0) / eigenvalues.length;
    const concentration = 1 / (1 + variance);

    // Combined stability index: higher = more stable
    const rawIndex = gapRatio * (1 - negativePenalty * 0.5) * concentration;

    return Math.max(0, Math.min(1, rawIndex));
  }

  /**
   * Build standard graph Laplacian matrix L = D - A
   * where D is the degree matrix (diagonal of row sums)
   * and A is the adjacency matrix
   */
  buildLaplacian(adjacency: number[][] | Float32Array): LaplacianMatrix {
    const n = adjacency instanceof Float32Array
      ? Math.floor(Math.sqrt(adjacency.length))
      : adjacency.length;

    const flat = adjacency instanceof Float32Array
      ? adjacency
      : new Float32Array(n * n).map((_, i) => adjacency[Math.floor(i / n)]?.[i % n] ?? 0);

    return {
      data: this.buildLaplacianInternal(flat, n),
      size: n,
      type: 'graph',
    };
  }

  /**
   * Build normalized Laplacian matrix L_norm = I - D^(-1/2) A D^(-1/2)
   * Used for analyzing random walks and normalized cuts
   */
  buildNormalizedLaplacian(adjacency: number[][] | Float32Array): LaplacianMatrix {
    const n = adjacency instanceof Float32Array
      ? Math.floor(Math.sqrt(adjacency.length))
      : adjacency.length;

    const flat = adjacency instanceof Float32Array
      ? adjacency
      : new Float32Array(n * n).map((_, i) => adjacency[Math.floor(i / n)]?.[i % n] ?? 0);

    // Compute degrees
    const degrees = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let degree = 0;
      for (let j = 0; j < n; j++) {
        degree += flat[i * n + j] ?? 0;
      }
      degrees[i] = degree;
    }

    // Build normalized Laplacian: I - D^(-1/2) A D^(-1/2)
    const laplacian = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) {
          laplacian[i * n + j] = 1; // Identity
        } else {
          const di = degrees[i] ?? 0;
          const dj = degrees[j] ?? 0;
          if (di > 0 && dj > 0) {
            const aij = flat[i * n + j] ?? 0;
            laplacian[i * n + j] = -aij / Math.sqrt(di * dj);
          } else {
            laplacian[i * n + j] = 0;
          }
        }
      }
    }

    return {
      data: laplacian,
      size: n,
      type: 'normalized',
    };
  }

  /**
   * Create SpectralGap value object with interpretation
   */
  createSpectralGap(eigenvalues: number[]): SpectralGap {
    const value = this.computeSpectralGap(eigenvalues);

    let stabilityLevel: 'stable' | 'marginal' | 'unstable';
    if (value > 0.2) {
      stabilityLevel = 'stable';
    } else if (value > 0.05) {
      stabilityLevel = 'marginal';
    } else {
      stabilityLevel = 'unstable';
    }

    return {
      value,
      stable: value > this.stabilityThreshold,
      stabilityLevel,
    };
  }

  /**
   * Internal: Build Laplacian matrix from adjacency
   * L = D - A where D_ii = sum_j A_ij
   */
  private buildLaplacianInternal(adjacency: Float32Array, n: number): Float32Array {
    const laplacian = new Float32Array(n * n);

    for (let i = 0; i < n; i++) {
      let degree = 0;
      for (let j = 0; j < n; j++) {
        const val = adjacency[i * n + j] ?? 0;
        degree += val;
        laplacian[i * n + j] = -val; // Off-diagonal: -A_ij
      }
      laplacian[i * n + i] = degree; // Diagonal: D_ii
    }

    return laplacian;
  }

  /**
   * Power iteration with deflation for top k eigenvalues
   */
  private computeEigenvaluesPowerIteration(matrix: Float32Array, n: number): number[] {
    const eigenvalues: number[] = [];
    const workingMatrix = new Float32Array(matrix);
    const maxIterations = 100;

    // Compute top k eigenvalues using deflation
    const k = Math.min(n, 10); // Top 10 eigenvalues

    for (let eigenIndex = 0; eigenIndex < k; eigenIndex++) {
      // Power iteration for dominant eigenvalue
      let v = this.randomUnitVector(n);
      let eigenvalue = 0;

      for (let iter = 0; iter < maxIterations; iter++) {
        const Av = this.matrixVectorMultiply(workingMatrix, v, n);
        const newEigenvalue = this.dotProduct(v, Av);
        v = this.normalizeVector(Av);

        if (Math.abs(newEigenvalue - eigenvalue) < this.tolerance) {
          eigenvalue = newEigenvalue;
          break;
        }
        eigenvalue = newEigenvalue;
      }

      eigenvalues.push(eigenvalue);

      // Deflate: A' = A - lambda * v * v^T
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const vi = v[i] ?? 0;
          const vj = v[j] ?? 0;
          const idx = i * n + j;
          workingMatrix[idx] = (workingMatrix[idx] ?? 0) - eigenvalue * vi * vj;
        }
      }
    }

    return eigenvalues.sort((a, b) => b - a);
  }

  /**
   * Matrix-vector multiplication
   */
  private matrixVectorMultiply(matrix: Float32Array, vector: Float32Array, n: number): Float32Array {
    const result = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) {
        sum += (matrix[i * n + j] ?? 0) * (vector[j] ?? 0);
      }
      result[i] = sum;
    }
    return result;
  }

  /**
   * Normalize vector to unit length (L2 norm)
   */
  private normalizeVector(v: Float32Array): Float32Array {
    const norm = Math.sqrt(this.dotProduct(v, v));
    if (norm === 0) return v;

    const result = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) {
      result[i] = (v[i] ?? 0) / norm;
    }
    return result;
  }

  /**
   * Dot product of two vectors
   */
  private dotProduct(a: Float32Array, b: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
  }

  /**
   * Random unit vector for power iteration initialization
   */
  private randomUnitVector(n: number): Float32Array {
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      v[i] = Math.random() * 2 - 1; // [-1, 1]
    }
    return this.normalizeVector(v);
  }
}
