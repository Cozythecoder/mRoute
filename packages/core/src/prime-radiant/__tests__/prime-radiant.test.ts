/**
 * Prime Radiant Tests - Comprehensive test suite
 *
 * Tests for all mathematical verification components:
 * - Coherence checking (Sheaf Laplacian)
 * - Spectral analysis
 * - Consensus verification
 * - Divergent agent detection
 * - Embedding similarity
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  PrimeRadiant,
  CohomologyEngine,
  SpectralEngine,
  ConsensusEngine,
  createPrimeRadiant,
  createStrictPrimeRadiant,
  createLargeScalePrimeRadiant,
} from '../index.js';

describe('PrimeRadiant', () => {
  let pr: PrimeRadiant;

  beforeEach(() => {
    pr = createPrimeRadiant();
  });

  describe('Coherence Checking', () => {
    it('should detect coherent vectors (similar embeddings)', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.99, 0.01, 0]),
        new Float32Array([0.98, 0.02, 0]),
      ];

      const result = await pr.checkCoherence(vectors);

      expect(result.coherent).toBe(true);
      expect(result.energy).toBeLessThan(0.3);
      expect(result.confidence).toBeGreaterThan(0.7);
    });

    it('should detect incoherent vectors (divergent embeddings)', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0, 1, 0]),
        new Float32Array([0, 0, 1]),
      ];

      const result = await pr.checkCoherence(vectors);

      // Orthogonal vectors (cosine similarity = 0) indicate moderate incoherence
      expect(result.coherent).toBe(false);
      expect(result.energy).toBeGreaterThan(0.3);
    });

    it('should handle single vector (trivially coherent)', async () => {
      const result = await pr.checkCoherence([new Float32Array([1, 0, 0])]);

      expect(result.coherent).toBe(true);
      expect(result.energy).toBe(0);
    });

    it('should handle empty vectors', async () => {
      const result = await pr.checkCoherence([]);

      expect(result.coherent).toBe(true);
      expect(result.energy).toBe(0);
    });

    it('should compute coherence energy directly', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.9, 0.1, 0]),
        new Float32Array([0.8, 0.2, 0]),
      ];

      const energy = await pr.computeCoherenceEnergy(vectors);

      expect(energy).toBeGreaterThanOrEqual(0);
      expect(energy).toBeLessThanOrEqual(1);
    });

    it('should create coherence energy value object', () => {
      const low = pr.createCoherenceEnergy(0.1);
      expect(low.level).toBe('coherent');
      expect(low.coherent).toBe(true);

      const medium = pr.createCoherenceEnergy(0.5);
      expect(medium.level).toBe('warning');
      expect(medium.coherent).toBe(false);

      const high = pr.createCoherenceEnergy(0.8);
      expect(high.level).toBe('contradictory');
      expect(high.coherent).toBe(false);
    });

    it('should detect contradictions between vectors', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([-1, 0, 0]),  // Opposite direction
      ];

      const violations = await pr.detectContradictions(vectors);

      expect(violations.length).toBeGreaterThan(0);
      expect(violations[0]).toContain('Contradiction');
    });

    it('should use cache when enabled', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.9, 0.1, 0]),
      ];

      // First call - computes
      const result1 = await pr.checkCoherence(vectors, true);
      // Second call - from cache
      const result2 = await pr.checkCoherence(vectors, true);

      expect(result1.energy).toBe(result2.energy);
      expect(pr.getCacheStats().size).toBeGreaterThan(0);
    });
  });

  describe('Spectral Analysis', () => {
    it('should analyze stable triangle graph', async () => {
      const adjacency = [
        [0, 1, 1],
        [1, 0, 1],
        [1, 1, 0],
      ];

      const result = await pr.analyzeStability(adjacency);

      expect(result.stable).toBe(true);
      expect(result.eigenvalues.length).toBeGreaterThan(0);
      expect(result.spectralGap).toBeGreaterThan(0);
    });

    it('should analyze disconnected graph as unstable', async () => {
      const adjacency = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];

      const result = await pr.analyzeStability(adjacency);

      // Empty graph has all zero eigenvalues - spectral gap is 0 (unstable)
      expect(result.stable).toBe(false); // Gap of 0 is below threshold
      expect(result.eigenvalues.length).toBeGreaterThanOrEqual(0);
    });

    it('should compute eigenvalues', async () => {
      const matrix = [
        [2, -1, 0],
        [-1, 2, -1],
        [0, -1, 2],
      ];

      const eigenvalues = await pr.computeEigenvalues(matrix);

      expect(eigenvalues.length).toBeGreaterThan(0);
      expect(eigenvalues[0]).toBeGreaterThan(0);
    });

    it('should build Laplacian matrix', () => {
      const adjacency = [
        [0, 1, 1],
        [1, 0, 0],
        [1, 0, 0],
      ];

      const laplacian = pr.buildLaplacian(adjacency);

      expect(laplacian.size).toBe(3);
      expect(laplacian.type).toBe('graph');
      expect(laplacian.data.length).toBe(9);
    });

    it('should create spectral gap with interpretation', () => {
      const eigenvalues = [3, 1, 0];
      const gap = pr.createSpectralGap(eigenvalues);

      expect(gap.value).toBeGreaterThan(0);
      expect(gap.stabilityLevel).toBeDefined();
    });

    it('should compute stability index', () => {
      const spectral = new SpectralEngine();
      const eigenvalues = [2, 1, 0.5, 0.1];
      const index = spectral.computeStabilityIndex(eigenvalues);

      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(1);
    });
  });

  describe('Consensus Verification', () => {
    it('should verify consensus with aligned agents', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0], vote: true },
        { agentId: 'agent-3', embedding: [0.98, 0.02, 0], vote: true },
      ];

      const result = await pr.verifyConsensus(agentStates, {
        requireSpectralStability: false,
        requireCoherence: false,
      });

      // With relaxed requirements, unanimous votes should pass
      expect(result.voteAgreement).toBe(1);
      // Score combines votes, coherence (disabled), and spectral (disabled)
      expect(result.score.voteWeight).toBe(0.4);
    });

    it('should reject consensus with divergent agents', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0, 1, 0], vote: false },
        { agentId: 'agent-3', embedding: [0, 0, 1], vote: false },
      ];

      const result = await pr.verifyConsensus(agentStates);

      expect(result.achieved).toBe(false);
      expect(result.voteAgreement).toBeLessThan(0.67);
    });

    it('should handle split vote with 2/3 majority', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0], vote: true },
        { agentId: 'agent-3', embedding: [0.98, 0.02, 0], vote: false },
      ];

      const result = await pr.verifyConsensus(agentStates);

      expect(result.voteAgreement).toBeCloseTo(0.67, 1);
    });

    it('should require minimum agents', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
      ];

      await expect(pr.verifyConsensus(agentStates)).rejects.toThrow('Minimum');
    });

    it('should detect dimension mismatch', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [1, 0], vote: true },
        { agentId: 'agent-3', embedding: [0, 1, 0], vote: true },
      ];

      await expect(pr.verifyConsensus(agentStates)).rejects.toThrow('dimension');
    });

    it('should provide recommendation', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0], vote: true },
        { agentId: 'agent-3', embedding: [0.98, 0.02, 0], vote: true },
      ];

      const result = await pr.verifyConsensus(agentStates);

      expect(result.recommendation).toBeDefined();
      expect(result.recommendation.length).toBeGreaterThan(0);
    });

    it('should compute consensus score with weights', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0.95, 0.05, 0], vote: true },
        { agentId: 'agent-3', embedding: [0.9, 0.1, 0], vote: true },
      ];

      const score = await pr.computeConsensusScore(agentStates);

      expect(score.value).toBeGreaterThanOrEqual(0);
      expect(score.value).toBeLessThanOrEqual(1);
      expect(score.voteWeight).toBeDefined();
      expect(score.coherenceWeight).toBeDefined();
      expect(score.spectralWeight).toBeDefined();
    });

    it('should support quick consensus check', async () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0], vote: true },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0], vote: true },
        { agentId: 'agent-3', embedding: [0.98, 0.02, 0], vote: true },
      ];

      const achieved = await pr.checkConsensus(agentStates);

      expect(achieved).toBe(true);
    });
  });

  describe('Divergent Agent Detection', () => {
    it('should identify no divergent agents for aligned group', () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0] },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0] },
        { agentId: 'agent-3', embedding: [0.98, 0.02, 0] },
      ];

      const divergent = pr.identifyDivergentAgents(agentStates, 0.7);

      expect(divergent.length).toBe(3);
      expect(divergent.every((d) => !d.isDivergent)).toBe(true);
    });

    it('should identify divergent agent in mixed group', () => {
      const agentStates = [
        { agentId: 'agent-1', embedding: [1, 0, 0] },
        { agentId: 'agent-2', embedding: [0.99, 0.01, 0] },
        { agentId: 'outlier', embedding: [0, 1, 0] },
      ];

      const divergent = pr.identifyDivergentAgents(agentStates, 0.7);

      const outlier = divergent.find((d) => d.agentId === 'outlier');
      expect(outlier?.isDivergent).toBe(true);
      expect(outlier?.deviationScore).toBeGreaterThan(0);
    });

    it('should return empty for single agent', () => {
      const agentStates = [{ agentId: 'agent-1', embedding: [1, 0, 0] }];

      const divergent = pr.identifyDivergentAgents(agentStates);

      expect(divergent).toHaveLength(0);
    });
  });

  describe('Embedding Similarity', () => {
    it('should compute similarity matrix', () => {
      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0] },
        { agentId: 'a2', embedding: [0, 1, 0] },
        { agentId: 'a3', embedding: [0, 0, 1] },
      ];

      const matrix = pr.computeSimilarityMatrix(agentStates);

      expect(matrix.matrix).toHaveLength(3);
      expect(matrix.agents).toEqual(['a1', 'a2', 'a3']);
      expect(matrix.min).toBeLessThanOrEqual(matrix.max);
      expect(matrix.mean).toBeDefined();
    });

    it('should compute centroid', () => {
      const embeddings = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0, 1, 0]),
        new Float32Array([0, 0, 1]),
      ];

      const centroid = pr.computeCentroid(embeddings);

      expect(centroid.centroid).toHaveLength(3);
      expect(centroid.cohesionScore).toBeGreaterThanOrEqual(0);
      expect(centroid.cohesionScore).toBeLessThanOrEqual(1);
    });

    it('should compute cosine similarity between vectors', () => {
      const a = new Float32Array([1, 0, 0]);
      const b = new Float32Array([0, 1, 0]);
      const c = new Float32Array([1, 0, 0]);

      const simAB = pr.cosineSimilarity(a, b);
      const simAC = pr.cosineSimilarity(a, c);

      expect(simAB).toBeCloseTo(0, 5);
      expect(simAC).toBeCloseTo(1, 5);
    });

    it('should normalize embeddings', () => {
      const vectors = [
        new Float32Array([3, 4, 0]),  // Norm = 5
        new Float32Array([0, 0, 2]),  // Norm = 2
      ];

      const normalized = pr.normalizeEmbeddings(vectors);

      for (const v of normalized) {
        const norm = Math.sqrt(Array.from(v).reduce((s, x) => s + x * x, 0));
        expect(norm).toBeCloseTo(1, 5);
      }
    });
  });

  describe('Sheaf Operations', () => {
    it('should create sheaf from vectors', () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.9, 0.1, 0]),
        new Float32Array([0.8, 0.2, 0]),
      ];

      const sheaf = pr.createSheaf(vectors);

      expect(sheaf.vertices).toHaveLength(3);
      expect(sheaf.edges.length).toBeGreaterThan(0);
      expect(sheaf.restrictions.size).toBeGreaterThan(0);
    });

    it('should compute sheaf energy via cohomology engine', async () => {
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.99, 0.01, 0]),
        new Float32Array([0.98, 0.02, 0]),
      ];

      const sheaf = pr.createSheaf(vectors);
      const energy = await pr.cohomology.computeLaplacianEnergy(sheaf);

      expect(energy).toBeGreaterThanOrEqual(0);
      expect(energy).toBeLessThanOrEqual(1);
    });
  });

  describe('Vote Agreement', () => {
    it('should compute unanimous agreement', () => {
      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0], vote: true },
        { agentId: 'a2', embedding: [1, 0, 0], vote: true },
        { agentId: 'a3', embedding: [1, 0, 0], vote: true },
      ];

      const agreement = pr.computeVoteAgreement(agentStates);

      expect(agreement).toBe(1);
    });

    it('should compute split vote agreement', () => {
      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0], vote: true },
        { agentId: 'a2', embedding: [1, 0, 0], vote: true },
        { agentId: 'a3', embedding: [1, 0, 0], vote: false },
      ];

      const agreement = pr.computeVoteAgreement(agentStates);

      expect(agreement).toBeCloseTo(0.67, 2);
    });

    it('should handle string votes', () => {
      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0], vote: 'yes' },
        { agentId: 'a2', embedding: [1, 0, 0], vote: 'yes' },
        { agentId: 'a3', embedding: [1, 0, 0], vote: 'no' },
      ];

      const agreement = pr.computeVoteAgreement(agentStates);

      expect(agreement).toBeCloseTo(0.67, 2);
    });

    it('should handle abstentions', () => {
      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0], vote: true },
        { agentId: 'a2', embedding: [1, 0, 0], vote: true },
        { agentId: 'a3', embedding: [1, 0, 0] },  // No vote
      ];

      const agreement = pr.computeVoteAgreement(agentStates);

      expect(agreement).toBe(1); // Only counting voters
    });
  });

  describe('Factory Functions', () => {
    it('should create default PrimeRadiant', () => {
      const pr = createPrimeRadiant();

      expect(pr).toBeInstanceOf(PrimeRadiant);
      expect(pr.config).toBeDefined();
    });

    it('should create large-scale PrimeRadiant', () => {
      const pr = createLargeScalePrimeRadiant();

      expect(pr.config.consensus.minAgents).toBe(5);
      expect(pr.config.coherence.cacheTTL).toBe(120000);
    });

    it('should create strict PrimeRadiant', () => {
      const pr = createStrictPrimeRadiant();

      expect(pr.config.consensus.defaultThreshold).toBe(0.8);
      expect(pr.config.coherence.rejectThreshold).toBe(0.5);
    });

    it('should accept custom config', () => {
      const pr = createPrimeRadiant({
        coherence: { warnThreshold: 0.15, rejectThreshold: 0.7, cacheEnabled: true, cacheTTL: 60000 },
        consensus: { defaultThreshold: 0.75, minAgents: 3, maxDivergenceRatio: 0.2, maxCoherenceEnergy: 0.5 },
        spectral: { stabilityThreshold: 0.1, maxMatrixSize: 1000, tolerance: 1e-6 },
        embedding: { normalize: true, dimension: 'auto' },
      });

      expect(pr.config.coherence.warnThreshold).toBe(0.15);
      expect(pr.config.consensus.defaultThreshold).toBe(0.75);
    });
  });

  describe('Cache Management', () => {
    it('should clear cache', async () => {
      const vectors = [new Float32Array([1, 0, 0]), new Float32Array([0.9, 0.1, 0])];

      await pr.checkCoherence(vectors);
      expect(pr.getCacheStats().size).toBeGreaterThan(0);

      pr.clearCache();
      expect(pr.getCacheStats().size).toBe(0);
    });

    it('should report cache stats', () => {
      const stats = pr.getCacheStats();

      expect(stats.size).toBeDefined();
      expect(stats.enabled).toBe(true);
    });
  });

  describe('Performance', () => {
    it('should verify consensus in reasonable time', async () => {
      const agentStates = Array.from({ length: 10 }, (_, i) => ({
        agentId: `agent-${i}`,
        embedding: Array.from({ length: 50 }, () => Math.random()),
        vote: i % 3 !== 0,
      }));

      const startTime = performance.now();
      await pr.verifyConsensus(agentStates);
      const duration = performance.now() - startTime;

      expect(duration).toBeLessThan(200); // Should complete in < 200ms
    });

    it('should check coherence in reasonable time', async () => {
      const vectors = Array.from({ length: 20 }, () =>
        new Float32Array(Array.from({ length: 50 }, () => Math.random()))
      );

      const startTime = performance.now();
      await pr.checkCoherence(vectors);
      const duration = performance.now() - startTime;

      expect(duration).toBeLessThan(100); // Should complete in < 100ms
    });
  });
});

describe('Engines', () => {
  describe('CohomologyEngine', () => {
    it('should compute sheaf energy', async () => {
      const engine = new CohomologyEngine();
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.99, 0.01, 0]),
      ];

      const energy = await engine.computeSheafEnergy(vectors);

      expect(energy).toBeGreaterThanOrEqual(0);
      expect(energy).toBeLessThanOrEqual(1);
    });

    it('should create sheaf with custom edges', () => {
      const engine = new CohomologyEngine();
      const vectors = [
        new Float32Array([1, 0, 0]),
        new Float32Array([0.9, 0.1, 0]),
        new Float32Array([0.8, 0.2, 0]),
      ];

      const sheaf = engine.createSheaf(vectors, [[0, 1], [1, 2]]);

      expect(sheaf.edges).toHaveLength(2);
    });
  });

  describe('SpectralEngine', () => {
    it('should compute spectral gap', () => {
      const engine = new SpectralEngine();
      const eigenvalues = [3, 1, 0.5, 0.1];

      const gap = engine.computeSpectralGap(eigenvalues);

      expect(gap).toBeGreaterThan(0);
    });

    it('should build normalized Laplacian', () => {
      const engine = new SpectralEngine();
      const adjacency = [
        [0, 1, 1],
        [1, 0, 1],
        [1, 1, 0],
      ];

      const laplacian = engine.buildNormalizedLaplacian(adjacency);

      expect(laplacian.type).toBe('normalized');
      expect(laplacian.size).toBe(3);
    });
  });

  describe('ConsensusEngine', () => {
    it('should use custom config', async () => {
      const engine = new ConsensusEngine({
        threshold: 0.9,
        minAgents: 2,
      });

      const agentStates = [
        { agentId: 'a1', embedding: [1, 0, 0], vote: true },
        { agentId: 'a2', embedding: [1, 0, 0], vote: true },
      ];

      // Should not throw due to minAgents check
      const result = await engine.verifyConsensus(agentStates);
      // With 100% agreement and spectral/coherence passing
      expect(result.voteAgreement).toBe(1);
      expect(result.score.voteWeight).toBe(0.4); // Vote weight from config
    });
  });
});
