/**
 * Failure Tracking & Anti-Drift Mechanisms
 *
 * Implements sophisticated failure tracking to prevent:
 * - Time drift: Old failures affecting current state
 * - Count drift: Inaccurate failure counting
 * - Cascade failures: Multiple services failing together
 *
 * @module packages/core/resilience/failure-tracker
 */

import type { CircuitState } from './circuit-state.js';

/**
 * Failure entry with metadata
 */
export interface FailureEntry {
  timestamp: number;
  error: Error;
  errorType: string;
  source?: string;
  context?: Record<string, unknown>;
}

/**
 * Anti-drift configuration
 */
export interface AntiDriftConfig {
  /** Time window for failure tracking in ms (default: 60000) */
  rollingWindowMs: number;

  /** Maximum failures to track in window (default: 100) */
  maxFailureHistory: number;

  /** Minimum request volume before tripping (default: 5) */
  volumeThreshold: number;

  /** Enable timestamp synchronization */
  enableTimeSync: boolean;

  /** Bucket size for time-based grouping in ms (default: 5000) */
  timeBucketSizeMs: number;
}

/**
 * Default anti-drift configuration
 */
export const DEFAULT_ANTI_DRIFT_CONFIG: AntiDriftConfig = {
  rollingWindowMs: 60000,
  maxFailureHistory: 100,
  volumeThreshold: 5,
  enableTimeSync: true,
  timeBucketSizeMs: 5000,
};

/**
 * Failure statistics
 */
export interface FailureStats {
  totalFailures: number;
  failuresInWindow: number;
  uniqueErrorTypes: string[];
  lastFailureAt: Date | null;
  failureRate: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  timeSinceLastFailure: number;
}

/**
 * Time bucket for failure aggregation
 */
interface TimeBucket {
  startTime: number;
  endTime: number;
  failures: FailureEntry[];
}

/**
 * Failure tracker with anti-drift mechanisms
 */
export class FailureTracker {
  private failures: FailureEntry[] = [];
  private timeBuckets: Map<number, TimeBucket> = new Map();
  private lastPrunedAt: number = Date.now();
  private consecutiveFailures = 0;
  private totalRequests = 0;

  constructor(private config: AntiDriftConfig = DEFAULT_ANTI_DRIFT_CONFIG) {}

  /**
   * Record a failure
   */
  recordFailure(error: Error, context?: Record<string, unknown>): void {
    const now = Date.now();
    const errorType = error.name || 'UnknownError';

    const entry: FailureEntry = {
      timestamp: now,
      error,
      errorType,
      context,
    };

    this.failures.push(entry);
    this.consecutiveFailures++;
    this.totalRequests++;

    // Add to time bucket
    const bucketKey = Math.floor(now / this.config.timeBucketSizeMs);
    let bucket = this.timeBuckets.get(bucketKey);

    if (!bucket) {
      bucket = {
        startTime: bucketKey * this.config.timeBucketSizeMs,
        endTime: (bucketKey + 1) * this.config.timeBucketSizeMs,
        failures: [],
      };
      this.timeBuckets.set(bucketKey, bucket);
    }

    bucket.failures.push(entry);

    // Prune old entries periodically (every 10 failures or at least every 5s)
    if (
      this.failures.length % 10 === 0 ||
      now - this.lastPrunedAt > 5000
    ) {
      this.pruneOldEntries();
    }

    // Enforce max history limit
    if (this.failures.length > this.config.maxFailureHistory) {
      this.failures = this.failures.slice(-this.config.maxFailureHistory);
    }
  }

  /**
   * Record a success (resets consecutive failures)
   */
  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.totalRequests++;
  }

  /**
   * Get failure count within rolling window
   */
  getFailureCountInWindow(): number {
    this.pruneOldEntries();
    return this.failures.filter(
      f => f.timestamp >= Date.now() - this.config.rollingWindowMs
    ).length;
  }

  /**
   * Get comprehensive failure statistics
   */
  getStats(): FailureStats {
    this.pruneOldEntries();

    const now = Date.now();
    const cutoff = now - this.config.rollingWindowMs;
    const windowFailures = this.failures.filter(f => f.timestamp >= cutoff);

    const uniqueErrorTypes: string[] = [];
    const seenTypes = new Set<string>();
    windowFailures.forEach(f => {
      if (!seenTypes.has(f.errorType)) {
        seenTypes.add(f.errorType);
        uniqueErrorTypes.push(f.errorType);
      }
    });
    const lastFailure = this.failures[this.failures.length - 1];

    // Calculate trend
    const midPoint = cutoff + this.config.rollingWindowMs / 2;
    const firstHalf = windowFailures.filter(f => f.timestamp < midPoint).length;
    const secondHalf = windowFailures.filter(f => f.timestamp >= midPoint).length;

    let trend: FailureStats['trend'] = 'stable';
    if (secondHalf > firstHalf * 1.2) {
      trend = 'increasing';
    } else if (secondHalf < firstHalf * 0.8) {
      trend = 'decreasing';
    }

    return {
      totalFailures: this.failures.length,
      failuresInWindow: windowFailures.length,
      uniqueErrorTypes,
      lastFailureAt: lastFailure ? new Date(lastFailure.timestamp) : null,
      failureRate: this.totalRequests > 0 ? windowFailures.length / this.totalRequests : 0,
      trend,
      timeSinceLastFailure: lastFailure ? now - lastFailure.timestamp : Infinity,
    };
  }

  /**
   * Check if failure threshold is exceeded with volume consideration
   */
  isThresholdExceeded(threshold: number): boolean {
    this.pruneOldEntries();

    const windowFailures = this.getFailureCountInWindow();

    // Only trip if we have minimum volume
    if (this.totalRequests < this.config.volumeThreshold) {
      return false;
    }

    return windowFailures >= threshold;
  }

  /**
   * Get consecutive failure count
   */
  getConsecutiveFailures(): number {
    return this.consecutiveFailures;
  }

  /**
   * Reset all tracking
   */
  reset(): void {
    this.failures = [];
    this.timeBuckets.clear();
    this.consecutiveFailures = 0;
    this.totalRequests = 0;
    this.lastPrunedAt = Date.now();
  }

  /**
   * Get failure pattern analysis
   */
  getFailurePattern(): {
    burstDetected: boolean;
    burstRate: number;
    sustainedFailure: boolean;
    pattern: 'burst' | 'sustained' | 'intermittent' | 'none';
  } {
    this.pruneOldEntries();

    if (this.failures.length < 3) {
      return {
        burstDetected: false,
        burstRate: 0,
        sustainedFailure: false,
        pattern: 'none',
      };
    }

    const now = Date.now();
    const recentWindow = 10000; // 10 seconds
    const recentFailures = this.failures.filter(f => f.timestamp >= now - recentWindow);

    const burstRate = recentFailures.length / (recentWindow / 1000);
    const burstDetected = burstRate > 1.0; // More than 1 per second

    const sustainedWindow = 60000; // 60 seconds
    const sustainedFailures = this.failures.filter(f => f.timestamp >= now - sustainedWindow);
    const sustainedFailure = sustainedFailures.length >= 10;

    let pattern: 'burst' | 'sustained' | 'intermittent' | 'none' = 'none';
    if (burstDetected) {
      pattern = 'burst';
    } else if (sustainedFailure) {
      pattern = 'sustained';
    } else if (this.failures.length > 0) {
      pattern = 'intermittent';
    }

    return {
      burstDetected,
      burstRate,
      sustainedFailure,
      pattern,
    };
  }

  /**
   * Prune old entries outside rolling window
   */
  private pruneOldEntries(): void {
    const cutoff = Date.now() - this.config.rollingWindowMs;

    // Prune individual failures
    this.failures = this.failures.filter(f => f.timestamp >= cutoff);

    // Prune old time buckets
    const cutoffBucket = Math.floor(cutoff / this.config.timeBucketSizeMs);
    const keysToDelete: number[] = [];
    this.timeBuckets.forEach((_, key) => {
      if (key < cutoffBucket) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => this.timeBuckets.delete(key));

    this.lastPrunedAt = Date.now();
  }

  /**
   * Get time bucket distribution
   */
  getBucketDistribution(): Array<{ bucket: number; count: number }> {
    const distribution: Array<{ bucket: number; count: number }> = [];

    this.timeBuckets.forEach((bucket, key) => {
      distribution.push({
        bucket: key,
        count: bucket.failures.length,
      });
    });

    return distribution.sort((a, b) => a.bucket - b.bucket);
  }
}
