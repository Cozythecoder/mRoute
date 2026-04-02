/**
 * Resilience Patterns Library
 *
 * Production-grade fault tolerance and resilience patterns:
 * - Circuit Breaker: Prevent cascading failures
 * - Failure Tracker: Anti-drift mechanisms
 * - Recovery Detector: Smart service recovery
 * - Cascade Prevention: System-wide protection
 *
 * @module packages/core/resilience
 */

// Circuit Breaker Core
export {
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitBreakerRegistry,
  globalRegistry,
  DEFAULT_OPTIONS,
} from './circuit-breaker.js';

export type {
  CircuitBreakerOptions,
  CircuitContext,
  CircuitStats,
  ExecutionResult,
} from './circuit-breaker.js';

// Circuit State Machine
export {
  CircuitState,
  StateTransitionReason,
} from './circuit-state.js';

export type {
  StateTransition,
  CircuitStateSnapshot,
} from './circuit-state.js';

// Failure Tracking
export {
  FailureTracker,
  DEFAULT_ANTI_DRIFT_CONFIG,
} from './failure-tracker.js';

export type {
  FailureEntry,
  AntiDriftConfig,
  FailureStats,
} from './failure-tracker.js';

// Recovery Detection
export {
  RecoveryDetector,
  DEFAULT_RECOVERY_CONFIG,
} from './recovery-detector.js';

export type {
  RecoveryConfig,
  RecoveryMetrics,
} from './recovery-detector.js';

// Cascade Prevention
export {
  CascadePrevention,
  globalCascadePrevention,
  DEFAULT_CASCADE_CONFIG,
} from './cascade-prevention.js';

export type {
  ServiceDependency,
  CascadePreventionConfig,
  CascadeContext,
} from './cascade-prevention.js';
