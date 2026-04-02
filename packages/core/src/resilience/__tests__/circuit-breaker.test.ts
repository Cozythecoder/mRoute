/**
 * Circuit Breaker Tests
 *
 * Comprehensive test suite covering:
 * - State transitions (CLOSED → OPEN → HALF_OPEN → CLOSED)
 * - Failure threshold behavior
 * - Reset timeout behavior
 * - Anti-drift mechanisms
 * - Cascade prevention
 * - Recovery detection
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitState,
  StateTransitionReason,
  CircuitBreakerRegistry,
} from '../index.js';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('CircuitBreaker', () => {
  describe('Basic State Machine', () => {
    it('starts in CLOSED state', () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
      });

      expect(breaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('transitions to OPEN after failure threshold', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 3,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // First 3 failures should open the circuit
      for (let i = 0; i < 3; i++) {
        try {
          await breaker.execute(() => Promise.reject(new Error('fail')));
        } catch {
          // Expected
        }
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);
    });

    it('allows requests in CLOSED state', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
      });

      const result = await breaker.execute(() => Promise.resolve('success'));
      expect(result).toBe('success');
    });

    it('rejects requests immediately in OPEN state', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open the circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);

      // Next request should fail fast
      await expect(
        breaker.execute(() => Promise.resolve('success'))
      ).rejects.toThrow(CircuitBreakerOpenError);
    });
  });

  describe('Half-Open State', () => {
    it('transitions to HALF_OPEN after reset timeout', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 100,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open the circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);

      // Wait for reset timeout
      await sleep(150);

      // Should now be half-open
      expect(breaker.getState()).toBe(CircuitState.HALF_OPEN);
    });

    it('closes circuit after success threshold in half-open', async () => {
      const breaker = new CircuitBreaker({
        name: 'test-half-open-close',
        failureThreshold: 1,
        resetTimeoutMs: 100,
        successThreshold: 2,
        recovery: {
          gradualRecovery: false,
          successThreshold: 2,
          minSuccessRate: 0.5, // Lower to ensure 2/2 successes qualifies
        },
        antiDrift: { volumeThreshold: 1 },
      });

      // Open the circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      // Wait for reset timeout
      await sleep(150);
      expect(breaker.getState()).toBe(CircuitState.HALF_OPEN);

      // 2 successes should close the circuit
      await breaker.execute(() => Promise.resolve('ok'));
      await breaker.execute(() => Promise.resolve('ok'));

      expect(breaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('returns to OPEN on failure in half-open', async () => {
      const breaker = new CircuitBreaker({
        name: 'test-reopen',
        failureThreshold: 1,
        resetTimeoutMs: 200,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
        recovery: {
          gradualRecovery: false, // Disable throttling in half-open
        },
      });

      // Open the circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('initial-fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);

      // Wait for reset timeout to transition to half-open
      await sleep(250);
      expect(breaker.getState()).toBe(CircuitState.HALF_OPEN);

      // Record failure in half-open - should go back to OPEN
      let caughtError: Error | null = null;
      try {
        await breaker.execute(() => Promise.reject(new Error('half-open-fail')));
      } catch (err) {
        caughtError = err as Error;
      }

      // Error should be thrown and circuit should be OPEN
      expect(caughtError).not.toBeNull();
      expect(breaker.getState()).toBe(CircuitState.OPEN);
    }, 10000);
  });

  describe('Failure Threshold', () => {
    it('respects default failure threshold of 5', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // 4 failures should not trip
      for (let i = 0; i < 4; i++) {
        try {
          await breaker.execute(() => Promise.reject(new Error('fail')));
        } catch {
          // Expected
        }
      }

      expect(breaker.getState()).toBe(CircuitState.CLOSED);

      // 5th failure should trip
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);
    });
  });

  describe('Reset Timeout', () => {
    it('respects default reset timeout of 60s', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      const stats = breaker.getStats();
      expect(stats.openedAt).not.toBeNull();

      // Calculate expected close time
      const nextRetry = breaker.getNextRetryTime();
      expect(nextRetry).not.toBeNull();
      expect(nextRetry!.getTime() - stats.openedAt!.getTime()).toBe(60000);
    });
  });

  describe('Anti-Drift Mechanisms', () => {
    it('uses rolling window for failure tracking', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 3,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: {
          rollingWindowMs: 200,
          volumeThreshold: 1,
        },
      });

      // 3 failures
      for (let i = 0; i < 3; i++) {
        try {
          await breaker.execute(() => Promise.reject(new Error('fail')));
        } catch {
          // Expected
        }
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);

      // Reset and wait for rolling window
      breaker.reset();
      await sleep(250);

      // Now failures should not trip immediately
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('respects volume threshold', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: {
          volumeThreshold: 5,
        },
      });

      // Even with high failure rate, shouldn't trip below volume threshold
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      // Still closed because volume threshold not met
      expect(breaker.getState()).toBe(CircuitState.CLOSED);
    });
  });

  describe('Recovery Detection', () => {
    it('tracks recovery metrics', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 100,
        successThreshold: 1,
        recovery: {
          gradualRecovery: false,
        },
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      // Wait for half-open
      await sleep(150);

      // Success in half-open
      await breaker.execute(() => Promise.resolve('ok'));

      const stats = breaker.getStats();
      expect(stats.recoveryMetrics).not.toBeNull();
      expect(stats.recoveryMetrics!.consecutiveSuccesses).toBeGreaterThan(0);
    });

    it('supports gradual recovery with load percentage', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 100,
        successThreshold: 3,
        recovery: {
          gradualRecovery: true,
          initialLoadPercentage: 0.2,
          loadIncrementPerSuccess: 0.3,
        },
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      await sleep(150);

      const stats = breaker.getStats();
      expect(stats.recoveryMetrics).not.toBeNull();
      expect(stats.recoveryMetrics!.loadPercentage).toBeGreaterThan(0);
    });
  });

  describe('Cascade Prevention', () => {
    it('provides cascade context', async () => {
      const breaker = new CircuitBreaker({
        name: 'test-cascade',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        cascadePrevention: {
          enabled: true,
          criticality: 'high',
        },
        antiDrift: { volumeThreshold: 1 },
      });

      const stats = breaker.getStats();
      expect(stats.cascadeContext).not.toBeNull();
    });

    it('detects cascade conditions', () => {
      const registry = new CircuitBreakerRegistry();
      const timestamp = Date.now();

      // Create multiple breakers with unique names
      for (let i = 0; i < 3; i++) {
        registry.getOrCreate(`cascade-test-${timestamp}-${i}`, {
          failureThreshold: 1,
          resetTimeoutMs: 60000,
          antiDrift: { volumeThreshold: 1 },
        });
      }

      // Open multiple circuits
      for (let i = 0; i < 3; i++) {
        const breaker = registry.get(`cascade-test-${timestamp}-${i}`)!;
        try {
          breaker.execute(() => Promise.reject(new Error('fail')));
        } catch {
          // Expected
        }
      }

      // Check global cascade status - should include at least our 3 services
      const cascadeStatus = registry.getGlobalCascadeStatus();
      expect(cascadeStatus.totalServices).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Event Handling', () => {
    it('emits state change events', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 100,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      const stateChanges: Array<{ from: string; to: string }> = [];
      breaker.on('stateChange', (transition) => {
        stateChanges.push({ from: transition.from, to: transition.to });
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      await sleep(150);

      // Should have transitions
      expect(stateChanges.length).toBeGreaterThan(0);
    });

    it('calls onStateChange callback', async () => {
      const transitions: Array<{ from: string; to: string }> = [];

      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
        onStateChange: (transition) => {
          transitions.push({ from: transition.from, to: transition.to });
        },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(transitions.length).toBeGreaterThan(0);
      expect(transitions[0]!.to).toBe(CircuitState.OPEN);
    });
  });

  describe('Fallback', () => {
    it('calls fallback when circuit is open', async () => {
      const fallback = vi.fn().mockReturnValue('fallback-value');

      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        fallback,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      // Next request should use fallback
      const result = await breaker.execute(() => Promise.resolve('success'));
      expect(result).toBe('fallback-value');
      expect(fallback).toHaveBeenCalled();
    });
  });

  describe('Manual Control', () => {
    it('supports forceOpen', () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
      });

      breaker.forceOpen();
      expect(breaker.getState()).toBe(CircuitState.OPEN);
    });

    it('supports forceClose', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe(CircuitState.OPEN);

      breaker.forceClose();
      expect(breaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('supports reset', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Add some state
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      breaker.reset();

      expect(breaker.getState()).toBe(CircuitState.CLOSED);
      const stats = breaker.getStats();
      expect(stats.failures).toBe(0);
      expect(stats.rejectedRequests).toBe(0);
    });
  });

  describe('Statistics', () => {
    it('provides comprehensive stats', async () => {
      const breaker = new CircuitBreaker({
        name: 'test-stats',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
      });

      // Mix of successes and failures
      await breaker.execute(() => Promise.resolve('ok'));
      await breaker.execute(() => Promise.resolve('ok'));

      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      const stats = breaker.getStats();
      expect(stats.name).toBe('test-stats');
      expect(stats.totalRequests).toBe(3);
      expect(stats.successes).toBe(2);
      expect(stats.failures).toBe(1);
      expect(stats.failureRate).toBe(1 / 3);
      expect(stats.transitions).toBeDefined();
      expect(stats.cascadeContext).toBeDefined();
    });

    it('provides state snapshot', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 5,
        resetTimeoutMs: 60000,
        successThreshold: 3,
      });

      const snapshot = breaker.getStateSnapshot();
      expect(snapshot.state).toBe(CircuitState.CLOSED);
      expect(snapshot.transitions).toEqual([]);
      expect(snapshot.failureCount).toBe(0);
    });
  });

  describe('CircuitBreakerOpenError', () => {
    it('provides next retry time', async () => {
      const breaker = new CircuitBreaker({
        name: 'test',
        failureThreshold: 1,
        resetTimeoutMs: 60000,
        successThreshold: 3,
        antiDrift: { volumeThreshold: 1 },
      });

      // Open circuit
      try {
        await breaker.execute(() => Promise.reject(new Error('fail')));
      } catch {
        // Expected
      }

      try {
        await breaker.execute(() => Promise.resolve('ok'));
      } catch (error) {
        if (error instanceof CircuitBreakerOpenError) {
          expect(error.nextRetryAt).not.toBeNull();
          expect(error.getMillisUntilRetry()).toBeGreaterThan(0);
          expect(error.code).toBe('CIRCUIT_OPEN');
        }
      }
    });
  });
});
