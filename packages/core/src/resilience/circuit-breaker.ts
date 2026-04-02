/**
 * Circuit Breaker
 *
 * Production-grade circuit breaker implementation with:
 * - 3-state machine (CLOSED, OPEN, HALF_OPEN)
 * - Configurable failure threshold (default: 5)
 * - Configurable reset timeout (default: 60s)
 * - Anti-drift mechanisms (rolling windows, time sync)
 * - Cascade failure prevention
 * - Advanced recovery detection
 *
 * @module packages/core/resilience/circuit-breaker
 */

import { EventEmitter } from 'events';
import {
  CircuitState,
  StateTransitionReason,
  StateTransition,
  type CircuitStateSnapshot,
} from './circuit-state.js';
import {
  FailureTracker,
  type FailureStats,
  type AntiDriftConfig,
  DEFAULT_ANTI_DRIFT_CONFIG,
} from './failure-tracker.js';
import {
  RecoveryDetector,
  type RecoveryMetrics,
  type RecoveryConfig,
  DEFAULT_RECOVERY_CONFIG,
} from './recovery-detector.js';
import {
  CascadePrevention,
  type CascadeContext,
  globalCascadePrevention,
} from './cascade-prevention.js';

/**
 * Circuit breaker options
 */
export interface CircuitBreakerOptions {
  /** Unique name for identification */
  name: string;

  /** Failure threshold before opening (default: 5) */
  failureThreshold: number;

  /** Reset timeout in ms (default: 60000) */
  resetTimeoutMs: number;

  /** Success threshold in half-open to close (default: 3) */
  successThreshold: number;

  /** Anti-drift configuration */
  antiDrift?: Partial<AntiDriftConfig>;

  /** Recovery detection configuration */
  recovery?: Partial<RecoveryConfig>;

  /** Cascade prevention configuration */
  cascadePrevention?: {
    enabled?: boolean;
    dependencies?: string[];
    criticality?: 'critical' | 'high' | 'medium' | 'low';
  };

  /** Custom failure predicate */
  isFailure?: (error: Error) => boolean;

  /** Fallback function when circuit is open */
  fallback?: <T>(error: Error, context: CircuitContext) => T | Promise<T>;

  /** On state change callback */
  onStateChange?: (transition: StateTransition) => void;

  /** On circuit open callback */
  onOpen?: (stats: CircuitStats) => void;

  /** On circuit close callback */
  onClose?: (stats: CircuitStats) => void;

  /** Enable metrics collection */
  enableMetrics?: boolean;
}

/**
 * Default circuit breaker options
 */
export const DEFAULT_OPTIONS: Omit<CircuitBreakerOptions, 'name'> = {
  failureThreshold: 5,
  resetTimeoutMs: 60000,
  successThreshold: 3,
  enableMetrics: true,
};

/**
 * Circuit context for execution
 */
export interface CircuitContext {
  name: string;
  state: CircuitState;
  attempt: number;
  startTime: number;
}

/**
 * Circuit breaker statistics
 */
export interface CircuitStats {
  name: string;
  state: CircuitState;
  failures: number;
  successes: number;
  totalRequests: number;
  rejectedRequests: number;
  lastFailure: Date | null;
  lastSuccess: Date | null;
  openedAt: Date | null;
  closedAt: Date | null;
  stateSince: Date;
  failureRate: number;
  recoveryMetrics: RecoveryMetrics | null;
  failureStats: FailureStats | null;
  cascadeContext: CascadeContext | null;
  transitions: StateTransition[];
}

/**
 * Execution result
 */
export interface ExecutionResult<T> {
  success: boolean;
  result?: T;
  error?: Error;
  fromCache?: boolean;
  circuitState: CircuitState;
  executionTime: number;
}

/**
 * Circuit Breaker Implementation
 *
 * @example
 * const breaker = new CircuitBreaker({
 *   name: 'payment-service',
 *   failureThreshold: 5,
 *   resetTimeoutMs: 60000,
 * });
 *
 * try {
 *   const result = await breaker.execute(() => processPayment(order));
 * } catch (error) {
 *   // Handle circuit open or execution failure
 * }
 */
export class CircuitBreaker extends EventEmitter {
  private options: CircuitBreakerOptions;
  private state: CircuitState = CircuitState.CLOSED;
  private stateChangedAt: Date = new Date();
  private failureTracker: FailureTracker;
  private recoveryDetector: RecoveryDetector;
  private cascadePrevention: CascadePrevention;
  private transitions: StateTransition[] = [];
  private rejectedCount = 0;
  private lastFailure: Date | null = null;
  private lastSuccess: Date | null = null;
  private openedAt: Date | null = null;
  private closedAt: Date | null = null;
  private totalRequests = 0;
  private totalSuccesses = 0;
  private totalFailures = 0;
  private timeoutId?: ReturnType<typeof setTimeout>;
  private inHalfOpenTest = false;

  constructor(options: CircuitBreakerOptions) {
    super();
    this.options = { ...DEFAULT_OPTIONS, ...options };

    // Initialize failure tracker with anti-drift
    this.failureTracker = new FailureTracker({
      ...DEFAULT_ANTI_DRIFT_CONFIG,
      ...this.options.antiDrift,
    });

    // Initialize recovery detector
    this.recoveryDetector = new RecoveryDetector({
      ...DEFAULT_RECOVERY_CONFIG,
      ...this.options.recovery,
    });

    // Initialize cascade prevention
    this.cascadePrevention = globalCascadePrevention;
    if (this.options.cascadePrevention?.enabled !== false) {
      this.cascadePrevention.register(this.options.name, this, {
        dependencies: this.options.cascadePrevention?.dependencies,
        criticality: this.options.cascadePrevention?.criticality,
      });
    }
  }

  /**
   * Execute a function through the circuit breaker
   */
  async execute<T>(fn: () => Promise<T>, context?: Record<string, unknown>): Promise<T> {
    const startTime = Date.now();
    this.totalRequests++;

    // Check for state transitions
    this.checkStateTransition();

    // Get cascade context
    const cascadeContext = this.getCascadeContext();

    // Check if request should be allowed
    if (this.state === CircuitState.OPEN) {
      this.rejectedCount++;
      const error = new CircuitBreakerOpenError(
        `Circuit breaker '${this.options.name}' is open`,
        this.getNextRetryTime()
      );

      // Try fallback
      if (this.options.fallback) {
        const circuitContext: CircuitContext = {
          name: this.options.name,
          state: this.state,
          attempt: 1,
          startTime,
        };
        return this.options.fallback(error, circuitContext);
      }

      throw error;
    }

    // In half-open state, check if we should allow this request
    if (this.state === CircuitState.HALF_OPEN) {
      // Always allow first request in half-open state
      if (this.inHalfOpenTest) {
        // Already processing a test, throttle additional requests
        this.rejectedCount++;
        throw new CircuitBreakerOpenError(
          `Circuit breaker '${this.options.name}' is half-open - request throttled`,
          this.getNextRetryTime()
        );
      }
      if (!this.recoveryDetector.shouldAllowRequest()) {
        this.rejectedCount++;
        throw new CircuitBreakerOpenError(
          `Circuit breaker '${this.options.name}' is half-open - request throttled`,
          this.getNextRetryTime()
        );
      }
      this.inHalfOpenTest = true;
    }

    // Check cascade prevention
    if (cascadeContext.recommendation === 'block' && !cascadeContext.isCritical) {
      this.rejectedCount++;
      throw new CircuitBreakerOpenError(
        `Circuit breaker '${this.options.name}' blocked due to cascade prevention`,
        this.getNextRetryTime()
      );
    }

    try {
      const result = await fn();
      const executionTime = Date.now() - startTime;
      this.handleSuccess(executionTime);
      return result;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      // Check if this should count as a failure
      const isFailure = this.options.isFailure?.(err) ?? true;

      if (isFailure) {
        this.handleFailure(err, context);
      }

      throw error;
    } finally {
      this.inHalfOpenTest = false;
    }
  }

  /**
   * Execute with full result metadata
   */
  async executeWithMetadata<T>(
    fn: () => Promise<T>,
    context?: Record<string, unknown>
  ): Promise<ExecutionResult<T>> {
    const startTime = Date.now();

    try {
      const result = await this.execute(fn, context);
      return {
        success: true,
        result,
        circuitState: this.state,
        executionTime: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
        circuitState: this.state,
        executionTime: Date.now() - startTime,
      };
    }
  }

  /**
   * Get current state
   */
  getState(): CircuitState {
    this.checkStateTransition();
    return this.state;
  }

  /**
   * Get comprehensive statistics
   */
  getStats(): CircuitStats {
    this.checkStateTransition();

    const failureStats = this.failureTracker.getStats();
    const recoveryMetrics = this.state === CircuitState.HALF_OPEN
      ? this.recoveryDetector.getMetrics()
      : null;

    return {
      name: this.options.name,
      state: this.state,
      failures: this.totalFailures,
      successes: this.totalSuccesses,
      totalRequests: this.totalRequests,
      rejectedRequests: this.rejectedCount,
      lastFailure: this.lastFailure,
      lastSuccess: this.lastSuccess,
      openedAt: this.openedAt,
      closedAt: this.closedAt,
      stateSince: this.stateChangedAt,
      failureRate: this.totalRequests > 0 ? this.totalFailures / this.totalRequests : 0,
      recoveryMetrics,
      failureStats,
      cascadeContext: this.getCascadeContext(),
      transitions: [...this.transitions],
    };
  }

  /**
   * Force reset to closed state
   */
  reset(): void {
    const previousState = this.state;
    this.transitionTo(CircuitState.CLOSED, StateTransitionReason.MANUAL_OVERRIDE);
    this.failureTracker.reset();
    this.recoveryDetector.reset();
    this.rejectedCount = 0;
    this.totalRequests = 0;
    this.totalSuccesses = 0;
    this.totalFailures = 0;

    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
    }

    if (previousState !== this.state) {
      this.emit('reset', { from: previousState, to: CircuitState.CLOSED });
    }
  }

  /**
   * Force open the circuit
   */
  forceOpen(): void {
    if (this.state !== CircuitState.OPEN) {
      this.transitionTo(CircuitState.OPEN, StateTransitionReason.MANUAL_OVERRIDE);
    }
  }

  /**
   * Force close the circuit
   */
  forceClose(): void {
    if (this.state !== CircuitState.CLOSED) {
      this.transitionTo(CircuitState.CLOSED, StateTransitionReason.MANUAL_OVERRIDE);
    }
  }

  /**
   * Check if circuit allows requests
   */
  isAllowed(): boolean {
    this.checkStateTransition();

    switch (this.state) {
      case CircuitState.CLOSED:
        return true;
      case CircuitState.OPEN:
        return false;
      case CircuitState.HALF_OPEN:
        return this.recoveryDetector.shouldAllowRequest();
    }
  }

  /**
   * Get next retry time estimate
   */
  getNextRetryTime(): Date | null {
    if (this.state === CircuitState.OPEN && this.openedAt) {
      return new Date(this.openedAt.getTime() + this.options.resetTimeoutMs);
    }
    return null;
  }

  /**
   * Destroy the circuit breaker
   */
  destroy(): void {
    this.cascadePrevention.unregister(this.options.name);
    this.removeAllListeners();

    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }
  }

  /**
   * Handle successful execution
   */
  private handleSuccess(latencyMs: number): void {
    this.totalSuccesses++;
    this.lastSuccess = new Date();
    this.failureTracker.recordSuccess();
    this.recoveryDetector.recordSuccess(latencyMs);

    // Check if we should transition from half-open to closed
    if (this.state === CircuitState.HALF_OPEN) {
      const recoveryMetrics = this.recoveryDetector.getMetrics();

      if (recoveryMetrics.isRecovered) {
        this.transitionTo(CircuitState.CLOSED, StateTransitionReason.RECOVERY_DETECTED);
      }
    }
  }

  /**
   * Handle failed execution
   */
  private handleFailure(error: Error, context?: Record<string, unknown>): void {
    this.totalFailures++;
    this.lastFailure = new Date();
    this.failureTracker.recordFailure(error, context);
    this.recoveryDetector.recordFailure();

    // Check state-specific handling
    if (this.state === CircuitState.HALF_OPEN) {
      // Failed during half-open, go back to open
      this.transitionTo(CircuitState.OPEN, StateTransitionReason.HALF_OPEN_FAILURE);
      return;
    }

    // Check if we should open the circuit
    if (
      this.state === CircuitState.CLOSED &&
      this.failureTracker.isThresholdExceeded(this.options.failureThreshold)
    ) {
      this.transitionTo(CircuitState.OPEN, StateTransitionReason.FAILURE_THRESHOLD_EXCEEDED);
    }
  }

  /**
   * Check for automatic state transitions
   */
  private checkStateTransition(): void {
    if (this.state === CircuitState.OPEN && this.openedAt) {
      const elapsed = Date.now() - this.openedAt.getTime();

      if (elapsed >= this.options.resetTimeoutMs) {
        this.transitionTo(CircuitState.HALF_OPEN, StateTransitionReason.TIMEOUT_EXPIRED);
      }
    }
  }

  /**
   * Transition to new state
   */
  private transitionTo(newState: CircuitState, reason: StateTransitionReason): void {
    const previousState = this.state;

    if (previousState === newState) {
      return;
    }

    this.state = newState;
    this.stateChangedAt = new Date();

    const transition: StateTransition = {
      from: previousState,
      to: newState,
      reason,
      timestamp: new Date(),
    };

    this.transitions.push(transition);

    // Limit transition history
    if (this.transitions.length > 50) {
      this.transitions = this.transitions.slice(-50);
    }

    // Handle state-specific logic
    switch (newState) {
      case CircuitState.OPEN:
        this.openedAt = new Date();
        this.closedAt = null;
        this.recoveryDetector.reset();

        // Notify cascade prevention
        this.cascadePrevention.notifyCircuitOpen(this.options.name);

        // Schedule half-open transition
        this.scheduleHalfOpenTransition();

        // Emit events
        this.emit('open', { stats: this.getStats() });
        this.options.onOpen?.(this.getStats());
        break;

      case CircuitState.CLOSED:
        this.closedAt = new Date();
        this.openedAt = null;
        this.failureTracker.reset();

        if (this.timeoutId) {
          clearTimeout(this.timeoutId);
          this.timeoutId = undefined;
        }

        this.emit('close', { stats: this.getStats() });
        this.options.onClose?.(this.getStats());
        break;

      case CircuitState.HALF_OPEN:
        // Reset recovery detector for new evaluation
        this.recoveryDetector.reset();
        break;
    }

    // Always emit state change
    this.emit('stateChange', transition);
    this.options.onStateChange?.(transition);
  }

  /**
   * Schedule automatic transition to half-open
   */
  private scheduleHalfOpenTransition(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }

    this.timeoutId = setTimeout(() => {
      if (this.state === CircuitState.OPEN) {
        this.transitionTo(CircuitState.HALF_OPEN, StateTransitionReason.TIMEOUT_EXPIRED);
      }
    }, this.options.resetTimeoutMs);
  }

  /**
   * Get cascade prevention context
   */
  private getCascadeContext(): CascadeContext {
    return this.cascadePrevention.getCascadeContext(this.options.name);
  }

  /**
   * Get state snapshot
   */
  getStateSnapshot(): CircuitStateSnapshot {
    return {
      state: this.state,
      since: this.stateChangedAt,
      transitions: [...this.transitions],
      failureCount: this.totalFailures,
      successCount: this.totalSuccesses,
      consecutiveFailures: this.failureTracker.getConsecutiveFailures(),
      consecutiveSuccesses: this.recoveryDetector.getMetrics().consecutiveSuccesses,
    };
  }
}

/**
 * Circuit breaker open error
 */
export class CircuitBreakerOpenError extends Error {
  public readonly code = 'CIRCUIT_OPEN';

  constructor(
    message: string,
    public readonly nextRetryAt: Date | null
  ) {
    super(message);
    this.name = 'CircuitBreakerOpenError';
  }

  /**
   * Get milliseconds until next retry
   */
  getMillisUntilRetry(): number | null {
    if (!this.nextRetryAt) return null;
    return Math.max(0, this.nextRetryAt.getTime() - Date.now());
  }
}

/**
 * Circuit breaker registry for named instances
 */
export class CircuitBreakerRegistry {
  private breakers = new Map<string, CircuitBreaker>();

  /**
   * Get or create a circuit breaker
   */
  getOrCreate(name: string, options?: Partial<CircuitBreakerOptions>): CircuitBreaker {
    if (!this.breakers.has(name)) {
      this.breakers.set(
        name,
        new CircuitBreaker({
          name,
          failureThreshold: 5,
          resetTimeoutMs: 60000,
          successThreshold: 3,
          ...options,
        } as CircuitBreakerOptions)
      );
    }
    return this.breakers.get(name)!;
  }

  /**
   * Get existing circuit breaker
   */
  get(name: string): CircuitBreaker | undefined {
    return this.breakers.get(name);
  }

  /**
   * Register a circuit breaker
   */
  register(name: string, breaker: CircuitBreaker): void {
    this.breakers.set(name, breaker);
  }

  /**
   * Remove a circuit breaker
   */
  remove(name: string): boolean {
    const breaker = this.breakers.get(name);
    if (breaker) {
      breaker.destroy();
      return this.breakers.delete(name);
    }
    return false;
  }

  /**
   * Get all circuit breaker stats
   */
  getAllStats(): Record<string, CircuitStats> {
    const stats: Record<string, CircuitStats> = {};
    this.breakers.forEach((breaker, name) => {
      stats[name] = breaker.getStats();
    });
    return stats;
  }

  /**
   * Reset all circuit breakers
   */
  resetAll(): void {
    this.breakers.forEach(breaker => breaker.reset());
  }

  /**
   * Get global cascade status
   */
  getGlobalCascadeStatus(): ReturnType<CascadePrevention['getGlobalStatus']> {
    return globalCascadePrevention.getGlobalStatus();
  }

  /**
   * Clear all circuit breakers
   */
  clear(): void {
    this.breakers.forEach(breaker => breaker.destroy());
    this.breakers.clear();
  }
}

/**
 * Global circuit breaker registry
 */
export const globalRegistry = new CircuitBreakerRegistry();
