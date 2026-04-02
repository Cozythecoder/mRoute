/**
 * Prime Radiant - Mathematical Consensus Verification Types
 *
 * Core type definitions for sheaf cohomology, spectral analysis,
 * coherence checking, and multi-agent consensus verification.
 */

// ============================================================================
// Value Objects - Energy and Measurement Types
// ============================================================================

/**
 * Coherence Energy - measures contradiction level using Sheaf Laplacian
 * Range: [0, 1] where 0 = fully coherent, 1 = fully contradictory
 */
export interface CoherenceEnergy {
  readonly value: number;
  readonly coherent: boolean;
  readonly confidence: number;
  readonly level: 'coherent' | 'warning' | 'contradictory';
}

/**
 * Spectral Gap - difference between first and second eigenvalues
 * Positive gap indicates stability (from spectral graph theory)
 */
export interface SpectralGap {
  readonly value: number;
  readonly stable: boolean;
  readonly stabilityLevel: 'stable' | 'marginal' | 'unstable';
}

/**
 * Consensus Score - combined metric for multi-agent agreement
 */
export interface ConsensusScore {
  readonly value: number;        // [0, 1]
  readonly achieved: boolean;
  readonly coherenceWeight: number;
  readonly spectralWeight: number;
  readonly voteWeight: number;
}

/**
 * Betti Numbers - topological invariants from persistent homology
 * b0 = connected components, b1 = loops, b2 = voids
 */
export interface BettiNumbers {
  readonly values: number[];
  readonly b0: number;           // Connected components
  readonly b1: number;           // 1-dimensional holes (loops)
  readonly b2: number;           // 2-dimensional voids
  readonly connected: boolean;
  readonly hasLoops: boolean;
  readonly hasVoids: boolean;
}

/**
 * Persistence Diagram point - birth and death times for topological features
 */
export interface PersistencePoint {
  readonly birth: number;
  readonly death: number;
  readonly persistence: number;   // death - birth
  readonly dimension: number;
}

/**
 * Persistence Diagram - collection of persistence points
 */
export interface PersistenceDiagram {
  readonly points: PersistencePoint[];
  readonly maxPersistence: number;
  readonly totalPersistence: number;
}

// ============================================================================
// Agent and Consensus Types
// ============================================================================

/**
 * Agent state for consensus verification
 */
export interface AgentState {
  readonly agentId: string;
  readonly embedding: number[] | Float32Array;
  readonly vote?: boolean | string;
  readonly confidence?: number;
  readonly metadata?: Record<string, unknown>;
}

/**
 * Divergent agent detection result
 */
export interface DivergentAgent {
  readonly agentId: string;
  readonly centroidDistance: number;    // Distance from group centroid
  readonly similarityToCentroid: number;  // Cosine similarity to centroid
  readonly deviationScore: number;        // Normalized deviation
  readonly isDivergent: boolean;
}

/**
 * Consensus verification result
 */
export interface ConsensusVerification {
  readonly achieved: boolean;
  readonly score: ConsensusScore;
  readonly divergentAgents: DivergentAgent[];
  readonly coherenceResult: CoherenceResult;
  readonly spectralResult: SpectralResult;
  readonly voteAgreement: number;
  readonly recommendation: string;
  readonly timestamp: number;
}

/**
 * Multi-agent consensus configuration
 */
export interface ConsensusConfig {
  readonly threshold: number;              // Agreement threshold [0, 1]
  readonly minAgents: number;              // Minimum agents for consensus
  readonly maxDivergenceRatio: number;     // Max % of agents that can diverge
  readonly requireSpectralStability: boolean;
  readonly requireCoherence: boolean;
  readonly maxCoherenceEnergy: number;
}

// ============================================================================
// Coherence Types
// ============================================================================

/**
 * Result from coherence check using Sheaf Laplacian
 */
export interface CoherenceResult {
  readonly coherent: boolean;
  readonly energy: number;              // [0, 1]
  readonly violations: string[];
  readonly confidence: number;          // [0, 1]
  readonly pairwiseDissimilarities?: number[][];
}

/**
 * Sheaf structure for coherence computation
 * A sheaf assigns vector spaces (stalks) to vertices and linear maps
 * (restrictions) to edges, enabling local-to-global consistency checks.
 */
export interface Sheaf {
  readonly vertices: number[];                       // Vertex indices
  readonly edges: Array<[number, number]>;          // Edge pairs
  readonly restrictions: Map<string, Float32Array>; // Restriction maps
  readonly stalks?: Map<number, Float32Array>;       // Vector space stalks
}

// ============================================================================
// Spectral Types
// ============================================================================

/**
 * Result from spectral stability analysis
 */
export interface SpectralResult {
  readonly stable: boolean;
  readonly eigenvalues: number[];
  readonly spectralGap: number;
  readonly stabilityIndex: number;      // [0, 1]
  readonly fiedlerValue?: number;        // Second smallest eigenvalue
  readonly algebraicConnectivity?: number;
}

/**
 * Laplacian matrix types
 */
export interface LaplacianMatrix {
  readonly data: Float32Array;
  readonly size: number;
  readonly type: 'graph' | 'sheaf' | 'normalized' | 'random-walk';
}

// ============================================================================
// Embedding and Similarity Types
// ============================================================================

/**
 * Embedding similarity metrics
 */
export interface EmbeddingSimilarity {
  readonly cosine: number;
  readonly euclidean: number;
  readonly manhattan?: number;
  readonly correlation?: number;
}

/**
 * Similarity matrix for agent embeddings
 */
export interface SimilarityMatrix {
  readonly matrix: number[][];
  readonly agents: string[];
  readonly min: number;
  readonly max: number;
  readonly mean: number;
  readonly stdDev: number;
}

/**
 * Centroid analysis for embedding clusters
 */
export interface CentroidAnalysis {
  readonly centroid: number[];
  readonly centroidNorm: number;
  readonly avgDistance: number;
  readonly maxDistance: number;
  readonly cohesionScore: number;       // [0, 1]
}

// ============================================================================
// Engine Interfaces
// ============================================================================

/**
 * Cohomology Engine interface - Sheaf Laplacian coherence
 */
export interface ICohomologyEngine {
  checkCoherence(vectors: Float32Array[]): Promise<CoherenceResult>;
  computeLaplacianEnergy(sheaf: Sheaf): Promise<number>;
  computeSheafEnergy(vectors: Float32Array[]): Promise<number>;
  detectContradictions(vectors: Float32Array[]): Promise<string[]>;
  createSheaf(vectors: Float32Array[], edges?: Array<[number, number]>): Sheaf;
}

/**
 * Spectral Engine interface - stability analysis via eigenvalue decomposition
 */
export interface ISpectralEngine {
  analyzeStability(matrix: number[][]): Promise<SpectralResult>;
  computeEigenvalues(matrix: number[][] | Float32Array): Promise<number[]>;
  computeSpectralGap(eigenvalues: number[]): number;
  computeStabilityIndex(eigenvalues: number[]): number;
  buildLaplacian(adjacency: number[][] | Float32Array): LaplacianMatrix;
  buildNormalizedLaplacian(adjacency: number[][] | Float32Array): LaplacianMatrix;
}

/**
 * Consensus Engine interface - multi-agent verification
 */
export interface IConsensusEngine {
  verifyConsensus(agentStates: AgentState[], config?: Partial<ConsensusConfig>): Promise<ConsensusVerification>;
  identifyDivergentAgents(agentStates: AgentState[], threshold: number): DivergentAgent[];
  computeVoteAgreement(agentStates: AgentState[]): number;
  computeSimilarityMatrix(agentStates: AgentState[]): SimilarityMatrix;
  computeCentroid(embeddings: Float32Array[]): CentroidAnalysis;
}

// ============================================================================
// Configuration and Options
// ============================================================================

/**
 * Prime Radiant configuration
 */
export interface PrimeRadiantConfig {
  readonly coherence: {
    warnThreshold: number;      // Warn above this energy
    rejectThreshold: number;      // Block above this energy
    cacheEnabled: boolean;
    cacheTTL: number;
  };
  readonly spectral: {
    stabilityThreshold: number;   // Minimum spectral gap for stability
    maxMatrixSize: number;        // Maximum matrix dimension
    tolerance: number;            // Eigenvalue computation tolerance
  };
  readonly consensus: {
    defaultThreshold: number;
    minAgents: number;
    maxDivergenceRatio: number;
    maxCoherenceEnergy: number;
  };
  readonly embedding: {
    normalize: boolean;         // L2 normalize embeddings
    dimension: number | 'auto'; // Fixed or auto-detect dimension
  };
}

/**
 * Default configuration values
 */
export const DEFAULT_PRIME_RADIANT_CONFIG: PrimeRadiantConfig = {
  coherence: {
    warnThreshold: 0.3,
    rejectThreshold: 0.7,
    cacheEnabled: true,
    cacheTTL: 60000,
  },
  spectral: {
    stabilityThreshold: 0.1,
    maxMatrixSize: 1000,
    tolerance: 1e-6,
  },
  consensus: {
    defaultThreshold: 0.67,       // 2/3 majority
    minAgents: 3,
    maxDivergenceRatio: 0.2,      // Allow 20% minority
    maxCoherenceEnergy: 0.5,
  },
  embedding: {
    normalize: true,
    dimension: 'auto',
  },
};

// ============================================================================
// Error Types
// ============================================================================

export const PrimeRadiantErrorCodes = {
  INVALID_VECTORS: 'PR_INVALID_VECTORS',
  DIMENSION_MISMATCH: 'PR_DIMENSION_MISMATCH',
  MATRIX_SIZE_EXCEEDED: 'PR_MATRIX_SIZE_EXCEEDED',
  COHERENCE_VIOLATION: 'PR_COHERENCE_VIOLATION',
  INSUFFICIENT_AGENTS: 'PR_INSUFFICIENT_AGENTS',
  CONSENSUS_FAILED: 'PR_CONSENSUS_FAILED',
  SPECTRAL_INSTABILITY: 'PR_SPECTRAL_INSTABILITY',
} as const;

export type PrimeRadiantErrorCode =
  (typeof PrimeRadiantErrorCodes)[keyof typeof PrimeRadiantErrorCodes];

export class PrimeRadiantError extends Error {
  readonly code: PrimeRadiantErrorCode;

  constructor(code: PrimeRadiantErrorCode, message: string) {
    super(message);
    this.name = 'PrimeRadiantError';
    this.code = code;
  }
}
