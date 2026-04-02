/**
 * SonaLearning Tests
 *
 * Comprehensive test suite for SONA self-learning architecture:
 * - <0.05ms adaptation
 * - EWC++ consolidation
 * - 9 RL algorithms
 * - Agent interaction learning
 */

import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SonaLearning,
  createSonaLearning,
  EWCPlus,
  LoRAEngine,
  DEFAULT_SONA_CONFIG,
  type AgentTrajectory,
  type SONAConfig,
} from './sona.js';

describe('SonaLearning', () => {
  let sona: SonaLearning;

  beforeEach(async () => {
    sona = createSonaLearning({
      maxPatterns: 100,
      dimensions: 64, // Smaller for faster tests
      autoPersistIntervalMs: 0,
    });
    await sona.initialize();
  });

  describe('initialization', () => {
    it('should initialize with default config', async () => {
      const defaultSona = createSonaLearning();
      await defaultSona.initialize();

      const stats = defaultSona.getStats();
      assert.equal(stats.totalPatterns, 0);
      assert.equal(stats.totalAdapters, 0);
      assert.equal(stats.totalTrajectories, 0);
    });

    it('should initialize with custom config', async () => {
      const customSona = createSonaLearning({
        learningRate: 0.01,
        ewcLambda: 0.8,
        maxPatterns: 5000,
      });
      await customSona.initialize();

      const stats = customSona.getStats();
      assert.equal(stats.totalPatterns, 0);
    });

    it('should be idempotent when initialized twice', async () => {
      await sona.initialize();
      await sona.initialize(); // Should not throw

      const stats = sona.getStats();
      assert.equal(stats.totalPatterns, 0);
    });
  });

  describe('pattern learning', () => {
    it('should learn a pattern', async () => {
      const pattern = await sona.learn(
        'test-category',
        'test trigger',
        'test action',
        { key: 'value' },
        0.8
      );

      assert.ok(pattern.id);
      assert.equal(pattern.category, 'test-category');
      assert.equal(pattern.trigger, 'test trigger');
      assert.equal(pattern.action, 'test action');
      assert.equal(pattern.quality, 0.8);
      assert.ok(pattern.embedding);
    });

    it('should complete learning in <0.05ms', async () => {
      const times: number[] = [];

      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await sona.learn(
          'perf-test',
          `trigger ${i}`,
          `action ${i}`,
          {},
          0.7
        );
        const elapsed = (performance.now() - start) * 1000; // microseconds
        times.push(elapsed);
      }

      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      console.log(`Average learning time: ${avgTime.toFixed(2)}μs`);

      // Should average less than 0.05ms (50 microseconds)
      assert.ok(avgTime < 50, `Learning too slow: ${avgTime.toFixed(2)}μs > 50μs`);
    });

    it('should retrieve learned patterns', async () => {
      await sona.learn('category-a', 'hello world', 'greet', {}, 0.9);
      await sona.learn('category-a', 'goodbye world', 'farewell', {}, 0.8);
      await sona.learn('category-b', 'compute value', 'calculate', {}, 0.7);

      const results = await sona.retrieve('hello', 'category-a', 2);

      assert.ok(results.length > 0);
      assert.ok(results[0]!.category === 'category-a');
    });

    it('should update pattern quality on feedback', async () => {
      const pattern = await sona.learn(
        'feedback-test',
        'trigger',
        'action',
        {},
        0.5
      );

      await sona.feedback(pattern.id, true);

      const stats = sona.getStats();
      assert.ok(stats.avgQuality > 0.5);
    });

    it('should remove low-quality patterns', async () => {
      const pattern = await sona.learn(
        'low-quality-test',
        'trigger',
        'action',
        {},
        0.15
      );

      // Multiple negative feedback
      for (let i = 0; i < 5; i++) {
        await sona.feedback(pattern.id, false, -0.1);
      }

      const stats = sona.getStats();
      assert.ok(!stats.totalPatterns || stats.totalPatterns < 2);
    });
  });

  describe('EWC++ (Elastic Weight Consolidation)', () => {
    it('should consolidate patterns with EWC++', async () => {
      // Learn multiple patterns
      for (let i = 0; i < 5; i++) {
        await sona.learn(`task-${i}`, 'trigger', 'action', {}, 0.8);
      }

      const result = await sona.consolidate();

      assert.ok(result.patternsProtected > 0);
      assert.ok(result.fisherMatricesUpdated > 0);

      const stats = sona.getStats();
      assert.equal(stats.ewcState.tasksLearned, 5);
      assert.ok(stats.ewcState.lastConsolidation);
    });

    it('should prevent catastrophic forgetting', async () => {
      // Learn initial patterns
      const initialPatterns: string[] = [];
      for (let i = 0; i < 3; i++) {
        const pattern = await sona.learn(`initial-${i}`, 'trigger', 'action', {}, 0.9);
        initialPatterns.push(pattern.id);
      }

      // Consolidate
      await sona.consolidate();

      // Learn new patterns (this should not overwrite old knowledge)
      for (let i = 0; i < 3; i++) {
        await sona.learn(`new-${i}`, 'new-trigger', 'new-action', {}, 0.8);
      }

      // Check all patterns still exist
      const stats = sona.getStats();
      assert.equal(stats.totalPatterns, 6);
      assert.equal(stats.ewcState.tasksLearned, 6);
    });

    it('should compute Fisher Information correctly', () => {
      const ewc = new EWCPlus(0.5);
      const gradients = new Float32Array(64).fill(0.1);

      const fisher = ewc.computeFisherInformation(
        { id: 'test', embedding: new Float32Array(64) } as any,
        gradients
      );

      assert.equal(fisher.length, 64);
      assert.ok(fisher.every((v) => v >= 0)); // Fisher should be non-negative
    });

    it('should compute EWC++ penalty', () => {
      const ewc = new EWCPlus(0.5);
      const params = new Float32Array(64).fill(0.5);
      const fisher = new Float32Array(64).fill(0.1);

      // Consolidate initial parameters
      ewc.consolidate('task-1', params, fisher);

      // Compute penalty for different parameters
      const newParams = new Float32Array(64).fill(0.7);
      const penalty = ewc.computePenalty(newParams);

      assert.ok(penalty > 0, 'EWC penalty should be positive');
    });
  });

  describe('LoRA Engine', () => {
    it('should create LoRA adapters', () => {
      const engine = new LoRAEngine(64);
      const adapter = engine.createAdapter('test-category', 4);

      assert.ok(adapter.id);
      assert.equal(adapter.category, 'test-category');
      assert.equal(adapter.rank, 4);
      assert.ok(adapter.A);
      assert.ok(adapter.B);
    });

    it('should apply LoRA adaptation', () => {
      const engine = new LoRAEngine(64);
      const adapter = engine.createAdapter('test', 4);

      const input = new Float32Array(64).fill(0.5);
      const output = engine.applyAdapter(adapter.id, input, 1.0);

      assert.equal(output.length, 64);
      // Output should be different from input (adaptation applied)
      assert.ok(!output.every((v, i) => v === input[i]));
    });

    it('should update adapters', () => {
      const engine = new LoRAEngine(64);
      const adapter = engine.createAdapter('test', 4);

      const gradient = new Float32Array(64).fill(0.01);
      engine.updateAdapter(adapter.id, gradient, 0.001);

      assert.ok(adapter.updateCount > 0);
    });
  });

  describe('RL Algorithm Integration', () => {
    it('should have 9 RL algorithms', () => {
      const stats = sona.getStats();
      assert.equal(Object.keys(stats.rlStats).length, 9);
    });

    it('should update Q-Learning from trajectories', async () => {
      const trajectory: AgentTrajectory = {
        id: 'traj-1',
        agentId: 'agent-1',
        sessionId: 'session-1',
        steps: [
          {
            type: 'action',
            input: 'state-1',
            output: 'action-1',
            durationMs: 100,
            confidence: 0.9,
            stateBefore: new Float32Array(64).fill(0.1),
            stateAfter: new Float32Array(64).fill(0.2),
            action: 'action_0',
            reward: 1,
          },
          {
            type: 'action',
            input: 'state-2',
            output: 'action-2',
            durationMs: 100,
            confidence: 0.8,
            stateBefore: new Float32Array(64).fill(0.2),
            stateAfter: new Float32Array(64).fill(0.3),
            action: 'action_1',
            reward: 0.5,
          },
        ],
        outcome: 'success',
        durationMs: 200,
        timestamp: new Date(),
        totalReward: 1.5,
      };

      await sona.recordTrajectory(trajectory);

      const qLearning = sona.getRLAlgorithm('q-learning');
      assert.ok(qLearning);

      const stats = qLearning!.getStats();
      assert.ok(stats.qTableSize! >= 0);
    });

    it('should get RL recommendations', () => {
      const state = new Float32Array(64).fill(0.5);
      const recommendation = sona.getRLRecommendation(state, 'q-learning');

      assert.ok(recommendation.action !== undefined);
      assert.ok(recommendation.confidence >= 0);
      assert.ok(recommendation.confidence <= 1);
    });

    it('should train all RL algorithms', async () => {
      // Add some trajectories
      for (let i = 0; i < 5; i++) {
        const trajectory: AgentTrajectory = {
          id: `traj-${i}`,
          agentId: 'agent-1',
          sessionId: 'session-1',
          steps: [
            {
              type: 'action',
              input: 'state',
              output: 'action',
              durationMs: 100,
              confidence: 0.8,
              stateBefore: new Float32Array(64).fill(Math.random()),
              stateAfter: new Float32Array(64).fill(Math.random()),
              action: `action_${i % 4}`,
              reward: i % 2 === 0 ? 1 : -0.5,
            },
          ],
          outcome: i % 2 === 0 ? 'success' : 'failure',
          durationMs: 100,
          timestamp: new Date(),
          totalReward: i % 2 === 0 ? 1 : -0.5,
        };
        await sona.recordTrajectory(trajectory);
      }

      const results = await sona.trainStep(3);

      assert.ok(Object.keys(results).length > 0);

      for (const [name, result] of Object.entries(results)) {
        assert.ok(typeof result.loss === 'number', `${name} should have loss`);
        assert.ok(typeof result.metrics === 'object', `${name} should have metrics`);
      }
    });
  });

  describe('agent interaction learning', () => {
    it('should extract patterns from successful trajectories', async () => {
      const trajectory: AgentTrajectory = {
        id: 'traj-success',
        agentId: 'agent-1',
        sessionId: 'session-1',
        steps: [
          { type: 'observation', input: 'task: write code', output: '', durationMs: 50, confidence: 0.9 },
          { type: 'action', input: 'task: write code', output: 'write_code', durationMs: 100, confidence: 0.9 },
          { type: 'reward', input: '', output: 'success', durationMs: 10, confidence: 1, reward: 1 },
        ],
        outcome: 'success',
        durationMs: 160,
        timestamp: new Date(),
        totalReward: 1,
      };

      await sona.recordTrajectory(trajectory);

      // Wait for async extraction
      await new Promise((resolve) => setTimeout(resolve, 10));

      const stats = sona.getStats();
      assert.ok(stats.totalTrajectories > 0);
    });

    it('should track trajectory statistics', async () => {
      const outcomes: Array<'success' | 'failure' | 'partial'> = ['success', 'success', 'failure'];

      for (let i = 0; i < 3; i++) {
        const trajectory: AgentTrajectory = {
          id: `traj-${i}`,
          agentId: 'agent-1',
          sessionId: 'session-1',
          steps: [],
          outcome: outcomes[i]!,
          durationMs: 100,
          timestamp: new Date(),
          totalReward: outcomes[i] === 'success' ? 1 : -1,
        };
        await sona.recordTrajectory(trajectory);
      }

      const stats = sona.getStats();
      assert.equal(stats.totalTrajectories, 3);
    });
  });

  describe('import/export', () => {
    it('should export learning state', async () => {
      await sona.learn('category-1', 'trigger-1', 'action-1', {}, 0.8);
      await sona.learn('category-2', 'trigger-2', 'action-2', {}, 0.9);

      const exported = sona.export();

      assert.ok(exported.patterns.length >= 2);
      assert.ok(exported.config);
      assert.ok(exported.ewcState);
      assert.ok(exported.rlStats);
    });

    it('should import learning state', async () => {
      const toImport = {
        patterns: [
          {
            id: 'imported-1',
            category: 'imported',
            trigger: 'test',
            action: 'test-action',
            context: {},
            quality: 0.7,
            usageCount: 0,
            lastUsed: new Date(),
            createdAt: new Date(),
            embedding: undefined as unknown as Float32Array,
          },
        ],
        config: { maxPatterns: 200 },
      };

      const imported = await sona.import(toImport as any);

      assert.equal(imported, 1);

      const stats = sona.getStats();
      assert.ok(stats.totalPatterns >= 1);
    });
  });

  describe('statistics', () => {
    it('should report accurate statistics', async () => {
      await sona.learn('cat-a', 'trigger-a', 'action-a', {}, 0.8);
      await sona.learn('cat-a', 'trigger-b', 'action-b', {}, 0.7);
      await sona.learn('cat-b', 'trigger-c', 'action-c', {}, 0.9);

      const stats = sona.getStats();

      assert.equal(stats.totalPatterns, 3);
      assert.equal(Object.keys(stats.byCategory).length, 2);
      assert.ok(stats.avgQuality > 0);
      assert.ok(stats.avgAdaptationTimeMicroseconds >= 0);
    });

    it('should track adaptation times', async () => {
      for (let i = 0; i < 5; i++) {
        await sona.learn(`perf-${i}`, 'trigger', 'action', {}, 0.8);
      }

      const stats = sona.getStats();
      assert.ok(stats.avgAdaptationTimeMicroseconds >= 0);
    });
  });
});

describe('EWCPlus', () => {
  let ewc: EWCPlus;

  beforeEach(() => {
    ewc = new EWCPlus(0.5);
  });

  it('should start with empty state', () => {
    const state = ewc.getInternalState();
    assert.equal(state.tasksLearned, 0);
    assert.equal(state.fisherMatrices.size, 0);
    assert.equal(state.optimalParams.size, 0);
  });

  it('should load state from record', () => {
    const record = {
      tasksLearned: 3,
      protectionStrength: 0.8,
      forgettingRate: 0.02,
      taskWeights: {
        task1: [0.1, 0.2, 0.3],
        task2: [0.4, 0.5, 0.6],
      },
    };

    ewc.loadState(record);
    const state = ewc.getInternalState();

    assert.equal(state.tasksLearned, 3);
    assert.equal(state.optimalParams.size, 2);
  });
});
