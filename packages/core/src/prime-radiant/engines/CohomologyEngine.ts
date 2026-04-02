/**
 * Cohomology Engine - Sheaf Laplacian Coherence
 *
 * Implements coherence checking using sheaf cohomology and Laplacian energy.
 * Energy 0 = fully coherent, Energy 1 = fully contradictory.
 *
 * Mathematical basis: Sheaf Laplacian theory (arXiv:1808.04718)
 *
 * A sheaf F on a graph assigns vector spaces F(v) to vertices and linear maps
 * F(e): F(v) -> F(w) to edges. The sheaf Laplacian measures local consistency
 * via the coboundary operator δ and its adjoint δ*:
 *
 * L_F = δ*δ (discrete Laplacian on cochains)
 *
 * Energy = ||δf||² where f is the 0-cochain (vertex assignment)
 *
 * Low energy means local sections (stalk values) agree on overlaps.
 * High energy indicates contradictions - incompatible local data.
 */

import type {
  ICohomologyEngine,
  CoherenceResult,
  CoherenceEnergy,
  Sheaf,
} from '../types.js';

/**
 * CohomologyEngine - Mathematical coherence verification via sheaf theory
 */
export class CohomologyEngine implements ICohomologyEngine {
  private readonly coherenceThreshold: number;
  private readonly contradictionThreshold: number;

  constructor(config?: { coherenceThreshold?: number; contradictionThreshold?: number }) {
    this.coherenceThreshold = config?.coherenceThreshold ?? 0.3;
    this.contradictionThreshold = config?.contradictionThreshold ?? 0.7;
  }

  /**
   * Check coherence of a set of vectors using Sheaf Laplacian energy
   *
   * Algorithm:
   * 1. Treat vectors as 0-cochains (values on vertices)
   * 2. Compute coboundary δ (difference across edges)
   * 3. Energy = ||δf||² (sum of squared edge differences)
   * 4. Apply sigmoid normalization to [0, 1]
   *
   * @param vectors - Array of embedding vectors to check
   * @returns CoherenceResult with energy and violation details
   */
  async checkCoherence(vectors: Float32Array[]): Promise<CoherenceResult> {
    if (vectors.length === 0) {
      return {
        coherent: true,
        energy: 0,
        violations: [],
        confidence: 1,
      };
    }

    if (vectors.length === 1) {
      return {
        coherent: true,
        energy: 0,
        violations: [],
        confidence: 1,
      };
    }

    // Ensure consistent dimensions
    const dim = vectors[0]?.length ?? 0;
    for (let i = 1; i < vectors.length; i++) {
      const vec = vectors[i];
      if (!vec) continue;

      if (vec.length !== dim) {
        throw new Error(
          `Vector dimension mismatch at index ${i}: expected ${dim}, got ${vec.length}`
        );
      }
    }

    const energy = await this.computeSheafLaplacianEnergy(vectors);
    const violations = await this.detectContradictions(vectors);

    return {
      coherent: energy < this.coherenceThreshold,
      energy,
      violations,
      confidence: 1 - energy,
    };
  }

  /**
   * Compute Sheaf Laplacian energy for coherence measurement
   *
   * For a sheaf F with:
   * - Stalks F(v) = R^n at each vertex
   * - Restrictions F(e): F(v) -> F(w) as projection maps
   *
   * The sheaf Laplacian is:
   * (L_F f)(v) = Σ_{e = v~w} (f(v) - F(e)^{-1} f(w))
   *
   * Energy = Σ_v ||(L_F f)(v)||² / (number of vertices)
   *
   * @param sheaf - Sheaf structure with vertices, edges, and restrictions
   * @returns Energy value [0, 1]
   */
  async computeLaplacianEnergy(sheaf: Sheaf): Promise<number> {
    const vectors: Float32Array[] = [];
    for (const restriction of sheaf.restrictions.values()) {
      vectors.push(restriction);
    }

    if (vectors.length === 0) {
      return 0;
    }

    return this.computeSheafLaplacianEnergy(vectors);
  }

  /**
   * Compute Sheaf Laplacian energy directly from vectors
   *
   * Uses the graph Laplacian approximation:
   * L = D - W where D is degree matrix, W is similarity matrix
   *
   * Energy = f^T L f = Σ_{i<j} w_ij ||f_i - f_j||²
   *
   * @param vectors - Embedding vectors (0-cochains)
   * @returns Energy value [0, 1]
   */
  async computeSheafEnergy(vectors: Float32Array[]): Promise<number> {
    return this.computeSheafLaplacianEnergy(vectors);
  }

  /**
   * Detect contradictions in a set of vectors
   *
   * Two vectors contradict if their cosine similarity is strongly negative
   * (indicating opposite directions in embedding space)
   *
   * @param vectors - Embedding vectors to analyze
   * @returns Array of violation descriptions
   */
  async detectContradictions(vectors: Float32Array[]): Promise<string[]> {
    if (vectors.length < 2) {
      return [];
    }

    const violations: string[] = [];
    const contradictionThreshold = -0.5; // Cosine similarity threshold

    for (let i = 0; i < vectors.length; i++) {
      for (let j = i + 1; j < vectors.length; j++) {
        const vecI = vectors[i];
        const vecJ = vectors[j];

        if (!vecI || !vecJ) continue;

        const similarity = this.cosineSimilarity(vecI, vecJ);

        // Highly dissimilar vectors (negative similarity) indicate contradiction
        if (similarity < contradictionThreshold) {
          violations.push(
            `Contradiction between vectors ${i} and ${j} (similarity: ${similarity.toFixed(3)})`
          );
        }
      }
    }

    return violations;
  }

  /**
   * Create a sheaf structure from vectors
   *
   * By default, creates a complete graph (all-to-all edges)
   * Can optionally specify custom edge structure
   *
   * @param vectors - Embedding vectors as stalks
   * @param edges - Optional custom edge structure
   * @returns Sheaf structure
   */
  createSheaf(
    vectors: Float32Array[],
    edges?: Array<[number, number]>
  ): Sheaf {
    const n = vectors.length;
    const vertices = Array.from({ length: n }, (_, i) => i);

    // Default: complete graph
    const sheafEdges: Array<[number, number]> = edges ?? [];
    if (edges === undefined) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          sheafEdges.push([i, j]);
        }
      }
    }

    // Restrictions are identity-like projections based on similarity
    const restrictions = new Map<string, Float32Array>();
    for (const [i, j] of sheafEdges) {
      const key = `${i}-${j}`;
      const vecI = vectors[i];
      const vecJ = vectors[j];

      if (vecI && vecJ) {
        // Restriction is weighted by similarity
        const sim = this.cosineSimilarity(vecI, vecJ);
        const weight = Math.max(0, sim);
        restrictions.set(key, new Float32Array([weight]));
      }
    }

    return {
      vertices,
      edges: sheafEdges,
      restrictions,
    };
  }

  /**
   * Create CoherenceEnergy value object from raw energy
   *
   * @param value - Raw energy value
   * @returns CoherenceEnergy with interpretation
   */
  createCoherenceEnergy(value: number): CoherenceEnergy {
    const clampedValue = Math.max(0, Math.min(1, value));

    let level: 'coherent' | 'warning' | 'contradictory';
    if (clampedValue < this.coherenceThreshold) {
      level = 'coherent';
    } else if (clampedValue < this.contradictionThreshold) {
      level = 'warning';
    } else {
      level = 'contradictory';
    }

    return {
      value: clampedValue,
      coherent: clampedValue < this.coherenceThreshold,
      confidence: 1 - clampedValue,
      level,
    };
  }

  /**
   * Internal: Compute Sheaf Laplacian energy from vectors
   *
   * Uses the approximation:
   * E(f) = Σ_{i<j} w_ij ||f_i - f_j||² / Σ_{i<j} w_ij
   *
   * where w_ij = max(0, 1 - similarity_ij) is the dissimilarity weight
   */
  private async computeSheafLaplacianEnergy(vectors: Float32Array[]): Promise<number> {
    const n = vectors.length;
    if (n < 2) return 0;

    // Build similarity matrix
    const similarities: number[][] = [];
    for (let i = 0; i < n; i++) {
      similarities[i] = [];
      for (let j = 0; j < n; j++) {
        const vecI = vectors[i];
        const vecJ = vectors[j];

        if (!vecI || !vecJ) {
          similarities[i]![j] = 0;
        } else {
          similarities[i]![j] = i === j ? 1 : this.cosineSimilarity(vecI, vecJ);
        }
      }
    }

    // Compute Laplacian energy
    let energy = 0;
    let totalWeight = 0;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const simVal = similarities[i]?.[j] ?? 0;
        const weight = Math.max(0, 1 - simVal); // Dissimilarity weight
        const vecI = vectors[i];
        const vecJ = vectors[j];

        if (!vecI || !vecJ) continue;

        const diffNorm = this.vectorNorm(this.vectorDifference(vecI, vecJ));

        energy += weight * diffNorm * diffNorm;
        totalWeight += weight;
      }
    }

    // Normalize to [0, 1]
    if (totalWeight === 0) return 0;
    const normalizedEnergy = energy / totalWeight;

    // Apply sigmoid to map to [0, 1] with nice thresholds
    // The shift of 2 centers the sigmoid so moderate disagreement gives ~0.5
    return 1 / (1 + Math.exp(-normalizedEnergy + 2));
  }

  /**
   * Compute cosine similarity between two vectors
   * sim = (a · b) / (||a|| ||b||)
   */
  private cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length) {
      throw new Error('Vectors must have the same dimension');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      const ai = a[i] ?? 0;
      const bi = b[i] ?? 0;
      dotProduct += ai * bi;
      normA += ai * ai;
      normB += bi * bi;
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) return 0;

    return dotProduct / denominator;
  }

  /**
   * Compute difference between two vectors (element-wise)
   */
  private vectorDifference(a: Float32Array, b: Float32Array): Float32Array {
    const result = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      result[i] = (a[i] ?? 0) - (b[i] ?? 0);
    }
    return result;
  }

  /**
   * Compute L2 norm of a vector
   */
  private vectorNorm(v: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < v.length; i++) {
      const vi = v[i] ?? 0;
      sum += vi * vi;
    }
    return Math.sqrt(sum);
  }
}
