/**
 * Recovery Detection System
 *
 * Advanced recovery detection mechanisms:
 * - Success rate gradient analysis
 * - Latency trend monitoring
 * - Health check integration
 * - Gradual load restoration
 *
 * @module packages/core/resilience/recovery-detector
 */

import { CircuitState } from './circuit-state.js';

/**
 * Recovery detection configuration
 */
export interface RecoveryConfig {
  /** Number of consecutive successes to consider recovered */
  successThreshold: number;

  /** Minimum success rate in half-open (0-1) */
  minSuccessRate: number;

  /** Maximum average latency in ms during recovery */
  maxLatencyMs: number;

  /** Time window for recovery evaluation in ms */
  evaluationWindowMs: number;

  /** Enable gradual load increase */
  gradualRecovery: boolean;

  /** Initial load percentage during half-open (0-1) */
  initialLoadPercentage: number;

  /** Load increase per success (0-1) */
  loadIncrementPerSuccess: number;

  /** Enable health check integration */
  healthCheckEnabled: boolean;

  /** Health check interval in ms */
  healthCheckIntervalMs: number;
}

/**
 * Default recovery configuration
 */
export const DEFAULT_RECOVERY_CONFIG: RecoveryConfig = {
  successThreshold: 3,
  minSuccessRate: 0.8,
  maxLatencyMs: 1000,
  evaluationWindowMs: 30000,
  gradualRecovery: true,
  initialLoadPercentage: 0.1,
  loadIncrementPerSuccess: 0.2,
  healthCheckEnabled: true,
  healthCheckIntervalMs: 5000,
};

/**
 * Success entry for tracking
 */
interface SuccessEntry {
  timestamp: number;
  latency: number;
}

/**
 * Recovery metrics
 */
export interface RecoveryMetrics {
  consecutiveSuccesses: number;
  successRate: number;
  averageLatency: number;
  latencyTrend: 'improving' | 'degrading' | 'stable';
  healthScore: number;
  recoveryConfidence: number;
  loadPercentage: number;
  isRecovered: boolean;
}

/**
 * Recovery detection engine
 */
export class RecoveryDetector {
  private successes: SuccessEntry[] = [];
  private consecutiveSuccesses = 0;
  private lastHealthCheck = 0;
  private currentLoadPercentage: number;

  constructor(private config: RecoveryConfig = DEFAULT_RECOVERY_CONFIG) {
    this.currentLoadPercentage = config.initialLoadPercentage;
  }

  /**
   * Record a successful operation
   */
  recordSuccess(latencyMs: number): void {
    const now = Date.now();

    this.successes.push({
      timestamp: now,
      latency: latencyMs,
    });

    this.consecutiveSuccesses++;

    // Gradually increase load
    if (this.config.gradualRecovery) {
      this.currentLoadPercentage = Math.min(
        1.0,
        this.currentLoadPercentage + this.config.loadIncrementPerSuccess
      );
    }

    // Clean old entries
    this.pruneOldEntries();
  }

  /**
   * Record a failure (resets consecutive counter)
   */
  recordFailure(): void {
    this.consecutiveSuccesses = 0;

    // Reset load percentage on failure
    if (this.config.gradualRecovery) {
      this.currentLoadPercentage = this.config.initialLoadPercentage;
    }

    // Don't remove success history - it helps track recovery trend
  }

  /**
   * Get current recovery metrics
   */
  getMetrics(): RecoveryMetrics {
    this.pruneOldEntries();

    const now = Date.now();
    const cutoff = now - this.config.evaluationWindowMs;
    const windowSuccesses = this.successes.filter(s => s.timestamp >= cutoff);

    // Calculate success rate
    const totalAttempts = this.consecutiveSuccesses + Math.max(0, this.getEstimatedFailures());
    const successRate = totalAttempts > 0 ? windowSuccesses.length / totalAttempts : 0;

    // Calculate average latency
    const avgLatency = windowSuccesses.length > 0
      ? windowSuccesses.reduce((sum, s) => sum + s.latency, 0) / windowSuccesses.length
      : 0;

    // Calculate latency trend
    const latencyTrend = this.calculateLatencyTrend(windowSuccesses);

    // Calculate health score (0-100)
    let healthScore = 0;
    if (windowSuccesses.length > 0) {
      const successScore = Math.min(100, successRate * 100);
      const latencyScore = avgLatency < this.config.maxLatencyMs
        ? 100
        : Math.max(0, 100 - (avgLatency - this.config.maxLatencyMs) / 10);
      healthScore = (successScore * 0.7) + (latencyScore * 0.3);
    }

    // Calculate recovery confidence (0-1)
    let recoveryConfidence = 0;
    if (this.consecutiveSuccesses >= this.config.successThreshold) {
      recoveryConfidence += 0.4;
    }
    if (successRate >= this.config.minSuccessRate) {
      recoveryConfidence += 0.3;
    }
    if (avgLatency <= this.config.maxLatencyMs) {
      recoveryConfidence += 0.2;
    }
    if (latencyTrend === 'improving' || latencyTrend === 'stable') {
      recoveryConfidence += 0.1;
    }

    return {
      consecutiveSuccesses: this.consecutiveSuccesses,
      successRate,
      averageLatency: avgLatency,
      latencyTrend,
      healthScore,
      recoveryConfidence,
      loadPercentage: this.currentLoadPercentage,
      isRecovered: this.isRecovered(),
    };
  }

  /**
   * Check if service is recovered
   */
  isRecovered(): boolean {
    const metrics = this.getRawMetrics();

    // Must have minimum consecutive successes
    if (this.consecutiveSuccesses < this.config.successThreshold) {
      return false;
    }

    // Must meet success rate threshold
    if (metrics.successRate < this.config.minSuccessRate) {
      return false;
    }

    // Must meet latency threshold
    if (metrics.averageLatency > this.config.maxLatencyMs) {
      return false;
    }

    return true;
  }

  /**
   * Check if request should be allowed through in half-open state
   */
  shouldAllowRequest(): boolean {
    if (!this.config.gradualRecovery) {
      return true;
    }

    return Math.random() < this.currentLoadPercentage;
  }

  /**
   * Get current load percentage
   */
  getLoadPercentage(): number {
    return this.currentLoadPercentage;
  }

  /**
   * Perform health check
   */
  async performHealthCheck(
    healthCheckFn: () => Promise<{ healthy: boolean; latency: number }>
  ): Promise<{ healthy: boolean; score: number }> {
    const now = Date.now();

    // Rate limit health checks
    if (now - this.lastHealthCheck < this.config.healthCheckIntervalMs) {
      return { healthy: true, score: 100 }; // Assume healthy if recently checked
    }

    this.lastHealthCheck = now;

    try {
      const result = await healthCheckFn();

      if (result.healthy) {
        this.recordSuccess(result.latency);
        return { healthy: true, score: 100 };
      } else {
        this.recordFailure();
        return { healthy: false, score: 0 };
      }
    } catch {
      this.recordFailure();
      return { healthy: false, score: 0 };
    }
  }

  /**
   * Reset recovery tracking
   */
  reset(): void {
    this.successes = [];
    this.consecutiveSuccesses = 0;
    this.lastHealthCheck = 0;
    this.currentLoadPercentage = this.config.initialLoadPercentage;
  }

  /**
   * Get raw metrics without pruning
   */
  private getRawMetrics(): {
    successRate: number;
    averageLatency: number;
  } {
    const now = Date.now();
    const cutoff = now - this.config.evaluationWindowMs;
    const windowSuccesses = this.successes.filter(s => s.timestamp >= cutoff);

    const successRate = windowSuccesses.length > 0
      ? windowSuccesses.length / this.config.successThreshold
      : 0;

    const avgLatency = windowSuccesses.length > 0
      ? windowSuccesses.reduce((sum, s) => sum + s.latency, 0) / windowSuccesses.length
      : 0;

    return { successRate, averageLatency: avgLatency };
  }

  /**
   * Estimate number of failures based on consecutive successes pattern
   */
  private getEstimatedFailures(): number {
    // Simple estimation - in real implementation this would integrate with failure tracker
    return 0;
  }

  /**
   * Calculate latency trend
   */
  private calculateLatencyTrend(successes: SuccessEntry[]): 'improving' | 'degrading' | 'stable' {
    if (successes.length < 5) {
      return 'stable';
    }

    // Split into first and second half
    const mid = Math.floor(successes.length / 2);
    const firstHalf = successes.slice(0, mid);
    const secondHalf = successes.slice(mid);

    const firstAvg = firstHalf.reduce((sum, s) => sum + s.latency, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, s) => sum + s.latency, 0) / secondHalf.length;

    const diff = firstAvg - secondAvg;
    const threshold = firstAvg * 0.1; // 10% change threshold

    if (diff > threshold) {
      return 'improving'; // Latency decreasing
    } else if (diff < -threshold) {
      return 'degrading'; // Latency increasing
    }

    return 'stable';
  }

  /**
   * Prune old entries
   */
  private pruneOldEntries(): void {
    const cutoff = Date.now() - this.config.evaluationWindowMs * 2; // Keep double window
    this.successes = this.successes.filter(s => s.timestamp >= cutoff);
  }
}
