/**
 * Base types and interfaces for CRDT (Conflict-free Replicated Data Types)
 */

import { VectorClock, type VectorClockData } from "./vector-clock.js";

/**
 * Delta update for efficient synchronization
 */
export interface CRDTDelta<T = unknown> {
  type: string;
  data: T;
  vectorClock: VectorClockData;
  timestamp: number;
  nodeId: string;
}

/**
 * Update event emitted by CRDTs
 */
export interface CRDTUpdateEvent<T = unknown> {
  type: "increment" | "decrement" | "add" | "remove" | "set" | "insert" | "merge" | "update";
  data: T;
  delta?: CRDTDelta;
  timestamp: number;
  nodeId: string;
}

/**
 * Base CRDT interface that all CRDT implementations must follow
 */
export interface ICRDT<T, Delta = unknown> {
  readonly nodeId: string;
  readonly type: string;

  /**
   * Merge another CRDT state into this one
   */
  merge(other: ICRDT<T, Delta> | Delta): void;

  /**
   * Generate a delta representing changes since a given vector clock
   */
  getDelta(since?: VectorClockData): Delta | null;

  /**
   * Apply a delta to this CRDT
   */
  applyDelta(delta: Delta): void;

  /**
   * Get the current value of the CRDT
   */
  value(): T;

  /**
   * Create a full clone of this CRDT
   */
  clone(): ICRDT<T, Delta>;

  /**
   * Serialize the CRDT state to a JSON-serializable object
   */
  toJSON(): object;

  /**
   * Check if this CRDT equals another (same state)
   */
  equals(other: ICRDT<T, Delta>): boolean;

  /**
   * Subscribe to CRDT update events
   */
  onUpdate(callback: (event: CRDTUpdateEvent) => void): () => void;

  /**
   * Get the current vector clock
   */
  getVectorClock(): VectorClock;
}

/**
 * Base class for CRDT implementations
 */
export abstract class BaseCRDT<T, Delta = unknown> implements ICRDT<T, Delta> {
  protected vectorClock: VectorClock;
  protected updateCallbacks: Set<(event: CRDTUpdateEvent) => void> = new Set();
  protected _nodeId: string;
  abstract readonly type: string;

  constructor(nodeId: string, initialClock?: VectorClockData) {
    this._nodeId = nodeId;
    this.vectorClock = new VectorClock(nodeId, initialClock);
  }

  get nodeId(): string {
    return this._nodeId;
  }

  abstract merge(other: ICRDT<T, Delta> | Delta): void;
  abstract getDelta(since?: VectorClockData): Delta | null;
  abstract applyDelta(delta: Delta): void;
  abstract value(): T;
  abstract clone(): ICRDT<T, Delta>;
  abstract toJSON(): object;
  abstract equals(other: ICRDT<T, Delta>): boolean;

  getVectorClock(): VectorClock {
    return this.vectorClock.clone();
  }

  onUpdate(callback: (event: CRDTUpdateEvent) => void): () => void {
    this.updateCallbacks.add(callback);
    return () => {
      this.updateCallbacks.delete(callback);
    };
  }

  protected notifyUpdate(event: Omit<CRDTUpdateEvent, "timestamp" | "nodeId">): void {
    const fullEvent: CRDTUpdateEvent = {
      ...event,
      timestamp: Date.now(),
      nodeId: this._nodeId
    };
    this.updateCallbacks.forEach(callback => callback(fullEvent));
  }

  protected incrementClock(): void {
    this.vectorClock.increment();
  }
}

/**
 * CRDT state comparison results
 */
export type CRDTComparisonResult = "equal" | "greater" | "less" | "concurrent";

/**
 * Compare two CRDTs using their vector clocks
 */
export function compareCRDTs<T, Delta>(
  a: ICRDT<T, Delta>,
  b: ICRDT<T, Delta>
): CRDTComparisonResult {
  const va = a.getVectorClock();
  const vb = b.getVectorClock();

  if (va.equals(vb)) return "equal";
  if (va.isBefore(vb)) return "less";
  if (va.isAfter(vb)) return "greater";
  return "concurrent";
}

/**
 * Options for CRDT synchronization
 */
export interface CRDTSyncOptions {
  /** Maximum number of deltas to buffer */
  maxDeltaBuffer?: number;

  /** Time-to-live for delta entries in milliseconds */
  deltaTTL?: number;

  /** Enable automatic garbage collection */
  autoGC?: boolean;

  /** GC interval in milliseconds */
  gcInterval?: number;
}

/**
 * CRDT serialization wrapper
 */
export interface CRDTSerialized {
  type: string;
  nodeId: string;
  vectorClock: VectorClockData;
  state: object;
}
