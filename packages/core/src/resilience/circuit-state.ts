/**
 * Circuit Breaker State Machine
 *
 * Represents the three fundamental states of a circuit breaker:
 * - CLOSED: Normal operation, requests flow through
 * - OPEN: Circuit broken, requests fail fast
 * - HALF_OPEN: Testing recovery with limited traffic
 *
 * @module packages/core/resilience/circuit-state
 */

/**
 * Circuit breaker states
 */
export enum CircuitState {
  /** Circuit is closed, requests flow normally */
  CLOSED = 'CLOSED',

  /** Circuit is open, requests are rejected immediately */
  OPEN = 'OPEN',

  /** Circuit is testing if service recovered */
  HALF_OPEN = 'HALF_OPEN',
}

/**
 * State transition reasons
 */
export enum StateTransitionReason {
  FAILURE_THRESHOLD_EXCEEDED = 'FAILURE_THRESHOLD_EXCEEDED',
  SUCCESS_THRESHOLD_REACHED = 'SUCCESS_THRESHOLD_REACHED',
  TIMEOUT_EXPIRED = 'TIMEOUT_EXPIRED',
  HALF_OPEN_FAILURE = 'HALF_OPEN_FAILURE',
  MANUAL_OVERRIDE = 'MANUAL_OVERRIDE',
  RECOVERY_DETECTED = 'RECOVERY_DETECTED',
  CASCADE_PREVENTION = 'CASCADE_PREVENTION',
}

/**
 * State transition record for audit trail
 */
export interface StateTransition {
  from: CircuitState;
  to: CircuitState;
  reason: StateTransitionReason;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

/**
 * Circuit state with metadata
 */
export interface CircuitStateSnapshot {
  state: CircuitState;
  since: Date;
  transitions: StateTransition[];
  failureCount: number;
  successCount: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
}
