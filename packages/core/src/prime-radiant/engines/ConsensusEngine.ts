/**
 * Consensus Engine - Multi-Agent Mathematical Verification
 *
 * Implements multi-agent consensus verification using:
 * - Embedding similarity analysis (cosine, euclidean)
 * - Sheaf Laplacian coherence checking
 * - Spectral stability analysis
 * - Divergent agent detection via centroid analysis
 *
 * Combines vote-based and embedding-based consensus for robust verification.
 */

import type {
  IConsensusEngine,
  AgentState,
  ConsensusVerification,
  ConsensusConfig,
  DivergentAgent,
  SimilarityMatrix,
  CentroidAnalysis,
  CoherenceResult,
  SpectralResult,
  PrimeRadiantConfig,
} from '../types.js';

import {
  DEFAULT_PRIME_RADIANT_CONFIG,
  PrimeRadiantError,
  PrimeRadiantErrorCodes,
} from '../types.js';

import { CohomologyEngine } from './CohomologyEngine.js';
import { SpectralEngine } from './SpectralEngine.js';

/**
 * ConsensusEngine - Mathematical multi-agent consensus verification
 */
export class ConsensusEngine implements IConsensusEngine {
  private cohomologyEngine: CohomologyEngine;
  private spectralEngine: SpectralEngine;
  private config: ConsensusConfig;

  constructor(config?: Partial<ConsensusConfig>) {
    this.config = {
      threshold: config?.threshold ?? DEFAULT_PRIME_RADIANT_CONFIG.consensus.defaultThreshold,
      minAgents: config?.minAgents ?? DEFAULT_PRIME_RADIANT_CONFIG.consensus.minAgents,
      maxDivergenceRatio: config?.maxDivergenceRatio ?? DEFAULT_PRIME_RADIANT_CONFIG.consensus.maxDivergenceRatio,
      requireSpectralStability: config?.requireSpectralStability ?? true,
      requireCoherence: config?.requireCoherence ?? true,
      maxCoherenceEnergy: config?.maxCoherenceEnergy ?? DEFAULT_PRIME_RADIANT_CONFIG.consensus.maxCoherenceEnergy,
    };

    this.cohomologyEngine = new CohomologyEngine();
    this.spectralEngine = new SpectralEngine();
  }

  /**
   * Verify multi-agent consensus mathematically
   *
   * Algorithm:
   * 1. Validate input (minimum agents, consistent dimensions)
   * 2. Compute vote agreement ratio
   * 3. Compute embedding coherence energy (Sheaf Laplacian)
   * 4. Compute spectral stability (eigenvalue analysis)
   * 5. Identify divergent agents
   * 6. Combine metrics into consensus score
   * 7. Generate recommendation
   *
   * @param agentStates - Array of agent states with embeddings and votes
   * @param customConfig - Optional configuration overrides
   * @returns ConsensusVerification result
   */
  async verifyConsensus(
    agentStates: AgentState[],
    customConfig?: Partial<ConsensusConfig>
  ): Promise<ConsensusVerification> {
    const config = { ...this.config, ...customConfig };
    const startTime = Date.now();

    // Validation
    if (agentStates.length === 0) {
      throw new PrimeRadiantError(
        PrimeRadiantErrorCodes.INSUFFICIENT_AGENTS,
        'No agent states provided'
      );
    }

    if (agentStates.length < config.minAgents) {
      throw new PrimeRadiantError(
        PrimeRadiantErrorCodes.INSUFFICIENT_AGENTS,
        `Minimum ${config.minAgents} agents required for consensus, got ${agentStates.length}`
      );
    }

    // Validate embedding dimensions
    const firstDim = agentStates[0]?.embedding.length ?? 0;
    for (let i = 1; i < agentStates.length; i++) {
      const dim = agentStates[i]?.embedding.length ?? 0;
      if (dim !== firstDim) {
        throw new PrimeRadiantError(
          PrimeRadiantErrorCodes.DIMENSION_MISMATCH,
          `Agent ${agentStates[i]?.agentId} has ${dim} dimensions, expected ${firstDim}`
        );
      }
    }

    // Convert to Float32Array
    const embeddings = agentStates.map((s) => {
      const emb = s.embedding;
      return emb instanceof Float32Array ? emb : new Float32Array(emb);
    });

    // Compute vote agreement
    const voteAgreement = this.computeVoteAgreement(agentStates);

    // Compute coherence
    const coherenceResult = await this.cohomologyEngine.checkCoherence(embeddings);

    // Compute spectral stability
    const similarityMatrix = this.computeSimilarityMatrix(agentStates);
    const adjacency = this.buildAdjacencyFromSimilarity(similarityMatrix.matrix);
    const spectralResult = await this.spectralEngine.analyzeStability(adjacency);

    // Identify divergent agents
    const divergentAgents = this.identifyDivergentAgents(agentStates, config.threshold);

    // Compute combined consensus score
    const consensusScore = this.computeConsensusScore(
      voteAgreement,
      coherenceResult.energy,
      spectralResult.stabilityIndex,
      divergentAgents.length,
      agentStates.length
    );

    // Determine if consensus is achieved
    const achieved = this.isConsensusAchieved(
      consensusScore.value,
      divergentAgents.filter((d) => d.isDivergent).length,
      agentStates.length,
      spectralResult.stable,
      coherenceResult.coherent,
      config
    );

    // Generate recommendation
    const recommendation = this.generateRecommendation(
      achieved,
      consensusScore.value,
      divergentAgents.filter((d) => d.isDivergent).length,
      agentStates.length,
      coherenceResult,
      spectralResult
    );

    return {
      achieved,
      score: consensusScore,
      divergentAgents,
      coherenceResult,
      spectralResult,
      voteAgreement,
      recommendation,
      timestamp: Date.now() - startTime,
    };
  }

  /**
   * Identify divergent agents using centroid distance analysis
   *
   * An agent is divergent if its similarity to the group centroid
   * falls below the consensus threshold.
   *
   * @param agentStates - Array of agent states
   * @param threshold - Minimum similarity threshold
   * @returns Array of divergent agent detections
   */
  identifyDivergentAgents(agentStates: AgentState[], threshold: number): DivergentAgent[] {
    if (agentStates.length < 2) return [];

    const embeddings = agentStates.map((s) => {
      const emb = s.embedding;
      return emb instanceof Float32Array ? emb : new Float32Array(emb);
    });

    // Compute centroid
    const centroidAnalysis = this.computeCentroid(embeddings);
    const centroid = new Float32Array(centroidAnalysis.centroid);

    const divergentAgents: DivergentAgent[] = [];

    for (let i = 0; i < agentStates.length; i++) {
      const agent = agentStates[i];
      const embedding = embeddings[i];

      if (!agent || !embedding) continue;

      const similarity = this.cosineSimilarity(embedding, centroid);
      const distance = Math.sqrt(this.vectorDistanceSquared(embedding, centroid));

      // Deviation score: 0 = at centroid, 1 = opposite
      const deviationScore = (1 - similarity) / 2;
      const isDivergent = similarity < threshold;

      divergentAgents.push({
        agentId: agent.agentId,
        centroidDistance: distance,
        similarityToCentroid: similarity,
        deviationScore,
        isDivergent,
      });
    }

    return divergentAgents;
  }

  /**
   * Compute vote-based agreement ratio
   *
   * Agreement = max_vote_count / total_votes
   *
   * @param agentStates - Array of agent states with votes
   * @returns Agreement ratio [0, 1]
   */
  computeVoteAgreement(agentStates: AgentState[]): number {
    const votes = agentStates
      .filter((s) => s.vote !== undefined)
      .map((s) => s.vote);

    if (votes.length < 2) return 1;

    // Count vote frequencies
    const voteCounts = new Map<string | boolean, number>();
    for (const vote of votes) {
      if (vote === undefined) continue;
      const key = typeof vote === 'boolean' ? String(vote) : vote;
      voteCounts.set(key, (voteCounts.get(key) || 0) + 1);
    }

    // Agreement is based on majority
    const values = Array.from(voteCounts.values());
    const maxCount = values.length > 0 ? Math.max(...values) : 0;
    return maxCount / votes.length;
  }

  /**
   * Compute pairwise similarity matrix for all agents
   *
   * @param agentStates - Array of agent states
   * @returns SimilarityMatrix with statistics
   */
  computeSimilarityMatrix(agentStates: AgentState[]): SimilarityMatrix {
    const n = agentStates.length;
    const embeddings = agentStates.map((s) => {
      const emb = s.embedding;
      return emb instanceof Float32Array ? emb : new Float32Array(emb);
    });

    const matrix: number[][] = [];
    const similarities: number[] = [];

    for (let i = 0; i < n; i++) {
      matrix[i] = [];
      for (let j = 0; j < n; j++) {
        const embI = embeddings[i];
        const embJ = embeddings[j];

        if (!embI || !embJ) {
          matrix[i]![j] = 0;
        } else if (i === j) {
          matrix[i]![j] = 1;
        } else {
          const sim = this.cosineSimilarity(embI, embJ);
          matrix[i]![j] = sim;
          if (i < j) similarities.push(sim);
        }
      }
    }

    // Compute statistics
    const min = similarities.length > 0 ? Math.min(...similarities) : 0;
    const max = similarities.length > 0 ? Math.max(...similarities) : 0;
    const mean = similarities.length > 0
      ? similarities.reduce((a, b) => a + b, 0) / similarities.length
      : 0;
    const variance = similarities.length > 0
      ? similarities.reduce((sum, s) => sum + (s - mean) ** 2, 0) / similarities.length
      : 0;
    const stdDev = Math.sqrt(variance);

    return {
      matrix,
      agents: agentStates.map((s) => s.agentId),
      min,
      max,
      mean,
      stdDev,
    };
  }

  /**
   * Compute centroid of embedding cluster
   *
   * Centroid = mean of all embeddings (L2 normalized)
   *
   * @param embeddings - Array of embedding vectors
   * @returns CentroidAnalysis with cohesion metrics
   */
  computeCentroid(embeddings: Float32Array[]): CentroidAnalysis {
    if (embeddings.length === 0) {
      return {
        centroid: [],
        centroidNorm: 0,
        avgDistance: 0,
        maxDistance: 0,
        cohesionScore: 0,
      };
    }

    const dim = embeddings[0]?.length ?? 0;
    const n = embeddings.length;

    // Compute centroid
    const centroid: number[] = new Array(dim).fill(0);
    for (const emb of embeddings) {
      for (let d = 0; d < dim; d++) {
        centroid[d] = (centroid[d] ?? 0) + (emb[d] ?? 0) / n;
      }
    }

    const centroidArray = new Float32Array(centroid);
    const centroidNorm = Math.sqrt(this.vectorDistanceSquared(centroidArray, new Float32Array(dim)));

    // Compute distances from centroid
    let totalDistance = 0;
    let maxDistance = 0;

    for (const emb of embeddings) {
      const dist = Math.sqrt(this.vectorDistanceSquared(emb, centroidArray));
      totalDistance += dist;
      maxDistance = Math.max(maxDistance, dist);
    }

    const avgDistance = totalDistance / n;

    // Cohesion score: higher = more clustered
    // Based on inverse average distance
    const cohesionScore = 1 / (1 + avgDistance);

    return {
      centroid,
      centroidNorm,
      avgDistance,
      maxDistance,
      cohesionScore,
    };
  }

  /**
   * Internal: Build adjacency matrix from similarity matrix
   * Uses threshold to convert similarity to adjacency
   */
  private buildAdjacencyFromSimilarity(similarityMatrix: number[][]): number[][] {
    const threshold = 0.5; // Similarity threshold for edge creation
    const n = similarityMatrix.length;
    const adjacency: number[][] = [];

    for (let i = 0; i < n; i++) {
      adjacency[i] = [];
      for (let j = 0; j < n; j++) {
        const sim = similarityMatrix[i]?.[j] ?? 0;
        adjacency[i]![j] = sim > threshold ? sim : 0;
      }
    }

    return adjacency;
  }

  /**
   * Internal: Compute combined consensus score
   *
   * Score = w_votes * voteAgreement + w_coherence * (1 - energy) + w_spectral * stabilityIndex
   *
   * Weights are normalized to sum to 1.
   */
  private computeConsensusScore(
    voteAgreement: number,
    coherenceEnergy: number,
    stabilityIndex: number,
    divergentCount: number,
    totalAgents: number
  ): ConsensusVerification['score'] {
    // Divergence penalty
    const divergenceRatio = divergentCount / totalAgents;
    const divergencePenalty = Math.min(1, divergenceRatio * 2); // Linear penalty up to 50%

    // Weighted combination
    const w_votes = 0.4;
    const w_coherence = 0.35;
    const w_spectral = 0.25;

    const rawScore =
      w_votes * voteAgreement +
      w_coherence * (1 - coherenceEnergy) +
      w_spectral * stabilityIndex;

    const value = Math.max(0, rawScore - divergencePenalty);

    return {
      value,
      achieved: value >= this.config.threshold,
      coherenceWeight: w_coherence,
      spectralWeight: w_spectral,
      voteWeight: w_votes,
    };
  }

  /**
   * Internal: Determine if consensus is achieved based on all criteria
   */
  private isConsensusAchieved(
    score: number,
    divergentCount: number,
    totalAgents: number,
    spectrallyStable: boolean,
    coherent: boolean,
    config: ConsensusConfig
  ): boolean {
    // Must meet threshold
    if (score < config.threshold) return false;

    // Must not have too many divergent agents
    const divergenceRatio = divergentCount / totalAgents;
    if (divergenceRatio > config.maxDivergenceRatio) return false;

    // Optional: spectral stability
    if (config.requireSpectralStability && !spectrallyStable) return false;

    // Optional: coherence
    if (config.requireCoherence && !coherent) return false;

    return true;
  }

  /**
   * Internal: Generate human-readable recommendation
   */
  private generateRecommendation(
    achieved: boolean,
    score: number,
    divergentCount: number,
    totalAgents: number,
    coherenceResult: CoherenceResult,
    spectralResult: SpectralResult
  ): string {
    if (achieved && divergentCount === 0) {
      return 'Strong consensus achieved - all agents are aligned';
    }

    if (achieved && divergentCount > 0) {
      return `Consensus achieved with ${divergentCount} minority agent(s) (${score.toFixed(2)} score)`;
    }

    const issues: string[] = [];

    if (score < this.config.threshold) {
      issues.push(`low agreement score (${score.toFixed(2)})`);
    }

    if (divergentCount > 0) {
      const ratio = (divergentCount / totalAgents) * 100;
      issues.push(`${divergentCount} divergent agents (${ratio.toFixed(0)}%)`);
    }

    if (!spectralResult.stable) {
      issues.push('spectral instability');
    }

    if (!coherenceResult.coherent) {
      issues.push(`high coherence energy (${coherenceResult.energy.toFixed(2)})`);
    }

    if (issues.length === 1) {
      return `Consensus not achieved: ${issues[0]}`;
    }

    return `Consensus not achieved: ${issues.join(', ')}`;
  }

  /**
   * Internal: Cosine similarity between vectors
   */
  private cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length) return 0;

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
   * Internal: Squared Euclidean distance between vectors
   */
  private vectorDistanceSquared(a: Float32Array, b: Float32Array): number {
    if (a.length !== b.length) return Infinity;

    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = (a[i] ?? 0) - (b[i] ?? 0);
      sum += diff * diff;
    }

    return sum;
  }
}
