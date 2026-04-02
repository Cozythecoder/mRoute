/**
 * Prime Radiant - Mathematical Consensus Verification System
 *
 * A comprehensive mathematical framework for verifying multi-agent consensus
 * and detecting contradictions in distributed AI systems.
 *
 * Core Components:
 * - Sheaf Laplacian coherence checking (CohomologyEngine)
 * - Spectral graph theory analysis (SpectralEngine)
 * - Multi-agent consensus verification (ConsensusEngine)
 * - Divergent agent detection
 * - Embedding similarity analysis
 *
 * Mathematical Foundations:
 * - Sheaf Cohomology: Local-to-global consistency via restriction maps
 * - Spectral Graph Theory: Stability via Laplacian eigenvalues
 * - Persistent Homology: Topological structure analysis
 * - Information Geometry: Embedding space coherence
 *
 * Usage:
 * ```typescript
 * const pr = new PrimeRadiant();
 *
 * // Verify multi-agent consensus
 * const result = await pr.verifyConsensus(agentStates);
 *
 * // Check coherence of information
 * const coherence = await pr.checkCoherence(vectors);
 *
 * // Analyze spectral stability
 * const stability = await pr.analyzeStability(adjacencyMatrix);
 * ```
 */

import type {
  PrimeRadiantConfig,
  AgentState,
  ConsensusVerification,
  ConsensusConfig,
  CoherenceResult,
  SpectralResult,
  Sheaf,
  DivergentAgent,
  SimilarityMatrix,
  CentroidAnalysis,
  CoherenceEnergy,
  SpectralGap,
  ConsensusScore,
  BettiNumbers,
  PersistenceDiagram,
} from './types.js';

import {
  DEFAULT_PRIME_RADIANT_CONFIG,
  PrimeRadiantError,
  PrimeRadiantErrorCodes,
} from './types.js';

import { CohomologyEngine } from './engines/CohomologyEngine.js';
import { SpectralEngine } from './engines/SpectralEngine.js';
import { ConsensusEngine } from './engines/ConsensusEngine.js';

// Re-export types and engines
export * from './types.js';
export { CohomologyEngine, SpectralEngine, ConsensusEngine };

/**
 * PrimeRadiant - Main class for mathematical consensus verification
 */
export class PrimeRadiant {
  readonly config: PrimeRadiantConfig;
  readonly cohomology: CohomologyEngine;
  readonly spectral: SpectralEngine;
  readonly consensus: ConsensusEngine;

  // Cache for coherence results
  private coherenceCache = new Map<string, CoherenceResult>();
  private cacheEnabled: boolean;

  constructor(config?: Partial<PrimeRadiantConfig>) {
    this.config = {
      coherence: { ...DEFAULT_PRIME_RADIANT_CONFIG.coherence, ...config?.coherence },
      spectral: { ...DEFAULT_PRIME_RADIANT_CONFIG.spectral, ...config?.spectral },
      consensus: { ...DEFAULT_PRIME_RADIANT_CONFIG.consensus, ...config?.consensus },
      embedding: { ...DEFAULT_PRIME_RADIANT_CONFIG.embedding, ...config?.embedding },
    };

    this.cacheEnabled = this.config.coherence.cacheEnabled;

    // Initialize engines with configuration
    this.cohomology = new CohomologyEngine({
      coherenceThreshold: this.config.coherence.warnThreshold,
      contradictionThreshold: this.config.coherence.rejectThreshold,
    });

    this.spectral = new SpectralEngine({
      stabilityThreshold: this.config.spectral.stabilityThreshold,
      maxMatrixSize: this.config.spectral.maxMatrixSize,
      tolerance: this.config.spectral.tolerance,
    });

    this.consensus = new ConsensusEngine({
      threshold: this.config.consensus.defaultThreshold,
      minAgents: this.config.consensus.minAgents,
      maxDivergenceRatio: this.config.consensus.maxDivergenceRatio,
      maxCoherenceEnergy: this.config.consensus.maxCoherenceEnergy,
    });
  }

  // ============================================================================
  // Consensus Verification
  // ============================================================================

  /**
   * Verify multi-agent consensus mathematically
   *
   * Performs comprehensive verification combining:
   * 1. Vote agreement analysis
   * 2. Sheaf Laplacian coherence checking
   * 3. Spectral stability analysis
   * 4. Divergent agent detection
   *
   * @param agentStates - Array of agent states with embeddings and votes
   * @param config - Optional configuration overrides
   * @returns ConsensusVerification with full analysis
   *
   * @example
   * ```typescript
   * const result = await primeRadiant.verifyConsensus([
   *   { agentId: 'agent-1', embedding: [0.9, 0.1, 0.0], vote: true },
   *   { agentId: 'agent-2', embedding: [0.85, 0.15, 0.0], vote: true },
   *   { agentId: 'agent-3', embedding: [0.2, 0.8, 0.0], vote: false }
   * ]);
   * ```
   */
  async verifyConsensus(
    agentStates: AgentState[],
    config?: Partial<ConsensusConfig>
  ): Promise<ConsensusVerification> {
    return this.consensus.verifyConsensus(agentStates, config);
  }

  /**
   * Quick consensus check - returns boolean result
   *
   * @param agentStates - Array of agent states
   * @param threshold - Agreement threshold (default: 0.67)
   * @returns Boolean indicating consensus achievement
   */
  async checkConsensus(
    agentStates: AgentState[],
    threshold?: number
  ): Promise<boolean> {
    try {
      const result = await this.verifyConsensus(agentStates, { threshold });
      return result.achieved;
    } catch {
      return false;
    }
  }

  // ============================================================================
  // Coherence Checking (Sheaf Laplacian)
  // ============================================================================

  /**
   * Check coherence of embedding vectors using Sheaf Laplacian
   *
   * Energy interpretation:
   * - 0.0-0.1: Fully coherent, safe to proceed
   * - 0.1-0.3: Minor inconsistencies, warning zone
   * - 0.3-0.7: Significant contradictions, needs review
   * - 0.7-1.0: Major contradictions, reject
   *
   * @param vectors - Array of embedding vectors
   * @param useCache - Whether to use caching (default: true)
   * @returns CoherenceResult with energy and violations
   *
   * @example
   * ```typescript
   * const result = await primeRadiant.checkCoherence([
   *   new Float32Array([0.9, 0.1]),
   *   new Float32Array([0.85, 0.15]),
   *   new Float32Array([0.2, 0.8])  // Contradictory
   * ]);
   * console.log(result.energy); // 0.62 - warning level
   * ```
   */
  async checkCoherence(
    vectors: Float32Array[] | number[][],
    useCache = true
  ): Promise<CoherenceResult> {
    // Convert to Float32Array if needed
    const floatVectors: Float32Array[] = vectors.map((v) =>
      v instanceof Float32Array ? v : new Float32Array(v)
    );

    // Check cache
    if (useCache && this.cacheEnabled) {
      const cacheKey = this.computeCacheKey(floatVectors);
      const cached = this.coherenceCache.get(cacheKey);
      if (cached) return cached;
    }

    const result = await this.cohomology.checkCoherence(floatVectors);

    // Store in cache
    if (useCache && this.cacheEnabled) {
      const cacheKey = this.computeCacheKey(floatVectors);
      this.coherenceCache.set(cacheKey, result);
      this.cleanCacheIfNeeded();
    }

    return result;
  }

  /**
   * Compute coherence energy directly
   *
   * @param vectors - Array of embedding vectors
   * @returns Energy value [0, 1]
   */
  async computeCoherenceEnergy(vectors: Float32Array[] | number[][]): Promise<number> {
    const result = await this.checkCoherence(vectors);
    return result.energy;
  }

  /**
   * Create a CoherenceEnergy value object with interpretation
   *
   * @param energy - Raw energy value
   * @returns CoherenceEnergy with level and confidence
   */
  createCoherenceEnergy(energy: number): CoherenceEnergy {
    return this.cohomology.createCoherenceEnergy(energy);
  }

  /**
   * Detect contradictions between embedding vectors
   *
   * @param vectors - Array of embedding vectors
   * @returns Array of violation descriptions
   */
  async detectContradictions(vectors: Float32Array[] | number[][]): Promise<string[]> {
    const floatVectors: Float32Array[] = vectors.map((v) =>
      v instanceof Float32Array ? v : new Float32Array(v)
    );
    return this.cohomology.detectContradictions(floatVectors);
  }

  // ============================================================================
  // Spectral Analysis
  // ============================================================================

  /**
   * Analyze stability using spectral graph theory
   *
   * Computes Laplacian eigenvalues and derives:
   * - Spectral gap (stability indicator)
   * - Stability index (normalized metric)
   * - Algebraic connectivity (Fiedler value)
   *
   * @param adjacencyMatrix - Graph adjacency matrix
   * @returns SpectralResult with stability metrics
   *
   * @example
   * ```typescript
   * const result = await primeRadiant.analyzeStability([
   *   [0, 1, 1],
   *   [1, 0, 1],
   *   [1, 1, 0]  // Triangle graph
   * ]);
   * console.log(result.stable); // true
   * console.log(result.spectralGap); // 0.5
   * ```
   */
  async analyzeStability(adjacencyMatrix: number[][]): Promise<SpectralResult> {
    return this.spectral.analyzeStability(adjacencyMatrix);
  }

  /**
   * Compute Laplacian matrix from adjacency
   *
   * L = D - A where D is degree matrix, A is adjacency
   *
   * @param adjacency - Adjacency matrix
   * @returns Laplacian matrix
   */
  buildLaplacian(adjacency: number[][]): { data: Float32Array; size: number; type: string } {
    return this.spectral.buildLaplacian(adjacency);
  }

  /**
   * Compute eigenvalues of a symmetric matrix
   *
   * Uses power iteration with deflation for efficiency.
   *
   * @param matrix - Square matrix
   * @returns Array of eigenvalues (sorted descending)
   */
  async computeEigenvalues(matrix: number[][] | Float32Array): Promise<number[]> {
    return this.spectral.computeEigenvalues(matrix);
  }

  /**
   * Create a SpectralGap value object
   *
   * @param eigenvalues - Array of eigenvalues
   * @returns SpectralGap with interpretation
   */
  createSpectralGap(eigenvalues: number[]): SpectralGap {
    return this.spectral.createSpectralGap(eigenvalues);
  }

  // ============================================================================
  // Divergent Agent Detection
  // ============================================================================

  /**
   * Identify agents that diverge from the group centroid
   *
   * @param agentStates - Array of agent states
   * @param threshold - Similarity threshold (default: 0.67)
   * @returns Array of divergent agent detections
   *
   * @example
   * ```typescript
   * const divergent = primeRadiant.identifyDivergentAgents(agentStates, 0.7);
   * for (const agent of divergent) {
   *   if (agent.isDivergent) {
   *     console.log(`${agent.agentId} diverges with score ${agent.deviationScore}`);
   *   }
   * }
   * ```
   */
  identifyDivergentAgents(
    agentStates: AgentState[],
    threshold?: number
  ): DivergentAgent[] {
    const thresh = threshold ?? this.config.consensus.defaultThreshold;
    return this.consensus.identifyDivergentAgents(agentStates, thresh);
  }

  // ============================================================================
  // Embedding Similarity Analysis
  // ============================================================================

  /**
   * Compute similarity matrix for agent embeddings
   *
   * @param agentStates - Array of agent states
   * @returns SimilarityMatrix with statistics
   */
  computeSimilarityMatrix(agentStates: AgentState[]): SimilarityMatrix {
    return this.consensus.computeSimilarityMatrix(agentStates);
  }

  /**
   * Compute centroid of embedding cluster
   *
   * @param embeddings - Array of embedding vectors
   * @returns CentroidAnalysis with cohesion metrics
   */
  computeCentroid(embeddings: Float32Array[] | number[][]): CentroidAnalysis {
    const floatVectors: Float32Array[] = embeddings.map((v) =>
      v instanceof Float32Array ? v : new Float32Array(v)
    );
    return this.consensus.computeCentroid(floatVectors);
  }

  /**
   * Compute cosine similarity between two vectors
   *
   * @param a - First vector
   * @param b - Second vector
   * @returns Cosine similarity [-1, 1]
   */
  cosineSimilarity(a: Float32Array | number[], b: Float32Array | number[]): number {
    const vecA = a instanceof Float32Array ? a : new Float32Array(a);
    const vecB = b instanceof Float32Array ? b : new Float32Array(b);

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      const ai = vecA[i] ?? 0;
      const bi = vecB[i] ?? 0;
      dotProduct += ai * bi;
      normA += ai * ai;
      normB += bi * bi;
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) return 0;

    return dotProduct / denominator;
  }

  // ============================================================================
  // Multi-Agent Consensus Scoring
  // ============================================================================

  /**
   * Compute consensus score with detailed breakdown
   *
   * @param agentStates - Array of agent states
   * @returns ConsensusScore with component weights
   */
  async computeConsensusScore(agentStates: AgentState[]): Promise<ConsensusScore> {
    const result = await this.verifyConsensus(agentStates);
    return result.score;
  }

  /**
   * Compute vote agreement ratio
   *
   * @param agentStates - Array of agent states with votes
   * @returns Agreement ratio [0, 1]
   */
  computeVoteAgreement(agentStates: AgentState[]): number {
    return this.consensus.computeVoteAgreement(agentStates);
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Clear coherence cache
   */
  clearCache(): void {
    this.coherenceCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; enabled: boolean } {
    return {
      size: this.coherenceCache.size,
      enabled: this.cacheEnabled,
    };
  }

  /**
   * Normalize embedding vectors (L2 normalization)
   *
   * @param vectors - Array of embedding vectors
   * @returns Normalized vectors
   */
  normalizeEmbeddings(vectors: Float32Array[] | number[][]): Float32Array[] {
    return vectors.map((v) => {
      const vec = v instanceof Float32Array ? v : new Float32Array(v);
      const norm = Math.sqrt(
        Array.from(vec).reduce((sum, x) => sum + x * x, 0)
      );
      if (norm === 0) return vec;
      return new Float32Array(vec.map((x) => x / norm));
    });
  }

  /**
   * Create a sheaf structure from vectors
   *
   * @param vectors - Embedding vectors as stalks
   * @param edges - Optional custom edge structure
   * @returns Sheaf structure
   */
  createSheaf(
    vectors: Float32Array[] | number[][],
    edges?: Array<[number, number]>
  ): Sheaf {
    const floatVectors: Float32Array[] = vectors.map((v) =>
      v instanceof Float32Array ? v : new Float32Array(v)
    );
    return this.cohomology.createSheaf(floatVectors, edges);
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private computeCacheKey(vectors: Float32Array[]): string {
    // Simple hash of vector data
    let hash = 0;
    for (const vec of vectors) {
      for (let i = 0; i < Math.min(vec.length, 10); i++) {
        const val = Math.round((vec[i] ?? 0) * 1000);
        hash = ((hash << 5) - hash + val) | 0;
      }
    }
    return `coh-${hash}-${vectors.length}`;
  }

  private cleanCacheIfNeeded(): void {
    const maxSize = 1000;
    if (this.coherenceCache.size > maxSize) {
      // Remove oldest entries (simple approach: clear half)
      const entries = Array.from(this.coherenceCache.entries());
      this.coherenceCache.clear();
      for (let i = entries.length / 2; i < entries.length; i++) {
        const entry = entries[i];
        if (entry) {
          this.coherenceCache.set(entry[0], entry[1]);
        }
      }
    }
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a PrimeRadiant instance with default configuration
 */
export function createPrimeRadiant(config?: Partial<PrimeRadiantConfig>): PrimeRadiant {
  return new PrimeRadiant(config);
}

/**
 * Create a PrimeRadiant instance optimized for large-scale consensus
 */
export function createLargeScalePrimeRadiant(): PrimeRadiant {
  return new PrimeRadiant({
    coherence: {
      cacheEnabled: true,
      cacheTTL: 120000,
      warnThreshold: 0.3,
      rejectThreshold: 0.7,
    },
    spectral: {
      maxMatrixSize: 2000,
      stabilityThreshold: 0.1,
      tolerance: 1e-6,
    },
    consensus: {
      defaultThreshold: 0.67,
      minAgents: 5,
      maxDivergenceRatio: 0.15,
      maxCoherenceEnergy: 0.4,
    },
  });
}

/**
 * Create a PrimeRadiant instance optimized for strict verification
 */
export function createStrictPrimeRadiant(): PrimeRadiant {
  return new PrimeRadiant({
    coherence: {
      cacheEnabled: true,
      cacheTTL: 30000,
      warnThreshold: 0.2,
      rejectThreshold: 0.5,
    },
    consensus: {
      defaultThreshold: 0.8,
      minAgents: 3,
      maxDivergenceRatio: 0.1,
      maxCoherenceEnergy: 0.3,
    },
    spectral: {
      stabilityThreshold: 0.2,
      maxMatrixSize: 1000,
      tolerance: 1e-6,
    },
  });
}
