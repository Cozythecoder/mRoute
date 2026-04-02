/**
 * PN-Counter (Positive-Negative Counter) CRDT
 * A counter that supports both increments and decrements.
 * Implemented as two G-Counters: one for increments (P) and one for decrements (N).
 * Value = P - N
 */

import { GCounter, type GCounterDelta, type GCounterSerialized } from "./g-counter.js";
import { BaseCRDT, type CRDTSerialized } from "./types.js";
import type { VectorClockData } from "./vector-clock.js";

export interface PNCounterDelta {
  pCounter: GCounterDelta;
  nCounter: GCounterDelta;
}

export interface PNCounterSerialized extends CRDTSerialized {
  pCounter: GCounterSerialized;
  nCounter: GCounterSerialized;
}

export class PNCounter extends BaseCRDT<number, PNCounterDelta> {
  readonly type = "PN_COUNTER";
  private pCounter: GCounter; // Positive increments
  private nCounter: GCounter; // Negative decrements

  constructor(
    nodeId: string,
    replicationGroup: string[] = [nodeId],
    initialState?: PNCounterSerialized
  ) {
    super(nodeId, initialState?.vectorClock);

    // Initialize or restore P and N counters
    if (initialState?.pCounter) {
      this.pCounter = GCounter.fromJSON(initialState.pCounter);
    } else {
      this.pCounter = new GCounter(nodeId, replicationGroup);
    }

    if (initialState?.nCounter) {
      this.nCounter = GCounter.fromJSON(initialState.nCounter);
    } else {
      this.nCounter = new GCounter(nodeId, replicationGroup);
    }

    // Subscribe to child counter updates
    this.pCounter.onUpdate((event) => {
      this.notifyUpdate({
        type: "increment",
        data: { pCounter: event.data }
      });
    });

    this.nCounter.onUpdate((event) => {
      this.notifyUpdate({
        type: "decrement",
        data: { nCounter: event.data }
      });
    });
  }

  /**
   * Increment the counter
   */
  increment(amount = 1): number {
    if (amount < 0) {
      throw new Error("Use decrement() for negative values");
    }

    this.pCounter.increment(amount);
    this.incrementClock();

    return this.value();
  }

  /**
   * Decrement the counter
   */
  decrement(amount = 1): number {
    if (amount < 0) {
      throw new Error("Use increment() for positive values");
    }

    this.nCounter.increment(amount);
    this.incrementClock();

    return this.value();
  }

  /**
   * Get the current value (P - N)
   */
  value(): number {
    return this.pCounter.value() - this.nCounter.value();
  }

  /**
   * Get the individual components
   */
  getComponents(): { positive: number; negative: number } {
    return {
      positive: this.pCounter.value(),
      negative: this.nCounter.value()
    };
  }

  /**
   * Get the raw values for a specific node
   */
  getNodeValues(nodeId: string): { positive: number; negative: number } {
    return {
      positive: this.pCounter.getNodeValue(nodeId),
      negative: this.nCounter.getNodeValue(nodeId)
    };
  }

  /**
   * Merge another PN-Counter or delta
   */
  merge(other: PNCounter | PNCounterDelta): void {
    let changed = false;

    if (other instanceof PNCounter) {
      // Store old values to detect changes
      const oldP = this.pCounter.value();
      const oldN = this.nCounter.value();

      this.pCounter.merge(other.pCounter);
      this.nCounter.merge(other.nCounter);
      this.vectorClock.merge(other.vectorClock);

      if (this.pCounter.value() !== oldP || this.nCounter.value() !== oldN) {
        changed = true;
      }
    } else {
      // Merge delta
      const oldP = this.pCounter.value();
      const oldN = this.nCounter.value();

      if (other.pCounter) {
        this.pCounter.applyDelta(other.pCounter);
      }
      if (other.nCounter) {
        this.nCounter.applyDelta(other.nCounter);
      }

      if (this.pCounter.value() !== oldP || this.nCounter.value() !== oldN) {
        changed = true;
      }
    }

    if (changed) {
      this.notifyUpdate({
        type: "merge",
        data: { value: this.value() }
      });
    }
  }

  /**
   * Generate a delta
   */
  getDelta(since?: VectorClockData): PNCounterDelta | null {
    const pDelta = this.pCounter.getDelta(since);
    const nDelta = this.nCounter.getDelta(since);

    if (!pDelta && !nDelta) return null;

    return {
      pCounter: pDelta ?? { payload: new Map(), vectorClock: {} },
      nCounter: nDelta ?? { payload: new Map(), vectorClock: {} }
    };
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: PNCounterDelta): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): PNCounter {
    const serialized = this.toJSON() as PNCounterSerialized;
    return new PNCounter(this._nodeId, undefined, serialized);
  }

  /**
   * Check equality
   */
  equals(other: PNCounter): boolean {
    return this.pCounter.equals(other.pCounter) &&
           this.nCounter.equals(other.nCounter) &&
           this.vectorClock.equals(other.vectorClock);
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      pCounter: this.pCounter.toJSON() as GCounterSerialized,
      nCounter: this.nCounter.toJSON() as GCounterSerialized
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON(data: PNCounterSerialized): PNCounter {
    return new PNCounter(data.nodeId, undefined, data);
  }

  /**
   * Add a node to the replication group
   */
  addNode(nodeId: string): void {
    this.pCounter.addNode(nodeId);
    this.nCounter.addNode(nodeId);
  }

  /**
   * Get the replication group
   */
  getReplicationGroup(): string[] {
    return this.pCounter.getReplicationGroup();
  }
}
