/**
 * G-Counter (Grow-only Counter) CRDT
 * A counter that can only be incremented, never decremented.
 * Each node only increments its own entry, merge takes the maximum.
 */

import { BaseCRDT, type CRDTSerialized, type CRDTDelta, type CRDTUpdateEvent } from "./types.js";
import type { VectorClockData } from "./vector-clock.js";

export interface GCounterDelta {
  payload: Map<string, number>;
  vectorClock: VectorClockData;
}

export interface GCounterSerialized extends CRDTSerialized {
  payload: { [nodeId: string]: number };
}

export class GCounter extends BaseCRDT<number, GCounterDelta> {
  readonly type = "G_COUNTER";
  private payload: Map<string, number>;
  private replicationGroup: Set<string>;

  constructor(
    nodeId: string,
    replicationGroup: string[] = [nodeId],
    initialState?: GCounterSerialized
  ) {
    super(nodeId, initialState?.vectorClock);

    this.payload = new Map();
    this.replicationGroup = new Set(replicationGroup);

    // Initialize counters for all nodes in replication group
    for (const node of replicationGroup) {
      this.payload.set(node, 0);
    }

    // Restore initial state if provided
    if (initialState?.payload) {
      for (const [node, value] of Object.entries(initialState.payload)) {
        this.payload.set(node, value);
        this.replicationGroup.add(node);
      }
    }
  }

  /**
   * Increment the counter by a positive amount
   * Only the owner node can increment its own counter
   */
  increment(amount = 1): number {
    if (amount < 0) {
      throw new Error("G-Counter only supports positive increments");
    }

    const oldValue = this.payload.get(this._nodeId) ?? 0;
    const newValue = oldValue + amount;

    this.payload.set(this._nodeId, newValue);
    this.incrementClock();

    this.notifyUpdate({
      type: "increment",
      data: { amount, oldValue, newValue }
    });

    return newValue;
  }

  /**
   * Get the current value (sum of all node counters)
   */
  value(): number {
    return Array.from(this.payload.values()).reduce((sum, val) => sum + val, 0);
  }

  /**
   * Get the value for a specific node
   */
  getNodeValue(nodeId: string): number {
    return this.payload.get(nodeId) ?? 0;
  }

  /**
   * Merge another G-Counter or delta into this one
   * Takes the maximum value for each node
   */
  merge(other: GCounter | GCounterDelta): void {
    const otherPayload = other instanceof GCounter
      ? other.payload
      : new Map(Object.entries(other.payload));

    let changed = false;

    for (const [node, otherValue] of otherPayload.entries()) {
      const currentValue = this.payload.get(node) ?? 0;
      if (otherValue > currentValue) {
        this.payload.set(node, otherValue);
        changed = true;
      }
      this.replicationGroup.add(node);
    }

    if (other instanceof GCounter) {
      this.vectorClock.merge(other.vectorClock);
    } else if (other.vectorClock) {
      this.vectorClock.merge(other.vectorClock);
    }

    if (changed) {
      this.notifyUpdate({
        type: "merge",
        data: { value: this.value() }
      });
    }
  }

  /**
   * Generate a delta representing the current state
   * For G-Counter, we can optimize by only sending values greater than the since clock
   */
  getDelta(since?: VectorClockData): GCounterDelta | null {
    if (!since) {
      // Return full state
      return {
        payload: new Map(this.payload),
        vectorClock: this.vectorClock.toObject()
      };
    }

    // Only include values that have changed since the given clock
    const deltaPayload = new Map<string, number>();
    let hasChanges = false;

    for (const [node, value] of this.payload.entries()) {
      const sinceValue = since[node] ?? 0;
      if (value > sinceValue) {
        deltaPayload.set(node, value);
        hasChanges = true;
      }
    }

    if (!hasChanges) return null;

    return {
      payload: deltaPayload,
      vectorClock: this.vectorClock.toObject()
    };
  }

  /**
   * Apply a delta to this counter
   */
  applyDelta(delta: GCounterDelta): void {
    this.merge(delta);
  }

  /**
   * Compare with another G-Counter
   * Returns: "equal", "greater", "less", or "concurrent"
   */
  compare(other: GCounter): "equal" | "greater" | "less" | "concurrent" {
    let allGreaterOrEqual = true;
    let allLessOrEqual = true;
    let atLeastOneGreater = false;
    let atLeastOneLess = false;

    // Check all nodes in both counters
    const allNodes = new Set([...this.payload.keys(), ...other.payload.keys()]);

    for (const node of allNodes) {
      const thisValue = this.payload.get(node) ?? 0;
      const otherValue = other.payload.get(node) ?? 0;

      if (thisValue > otherValue) {
        allLessOrEqual = false;
        atLeastOneGreater = true;
      } else if (thisValue < otherValue) {
        allGreaterOrEqual = false;
        atLeastOneLess = true;
      }
    }

    if (allGreaterOrEqual && allLessOrEqual) return "equal";
    if (allGreaterOrEqual && atLeastOneGreater) return "greater";
    if (allLessOrEqual && atLeastOneLess) return "less";
    return "concurrent";
  }

  /**
   * Create a full clone of this G-Counter
   */
  clone(): GCounter {
    const serialized = this.toJSON() as GCounterSerialized;
    return new GCounter(this._nodeId, Array.from(this.replicationGroup), serialized);
  }

  /**
   * Check if this counter equals another
   */
  equals(other: GCounter): boolean {
    if (this.payload.size !== other.payload.size) return false;

    for (const [node, value] of this.payload.entries()) {
      if (other.payload.get(node) !== value) return false;
    }

    return this.vectorClock.equals(other.vectorClock);
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    const payloadObj: { [nodeId: string]: number } = {};
    for (const [node, value] of this.payload.entries()) {
      payloadObj[node] = value;
    }

    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      payload: payloadObj,
      replicationGroup: Array.from(this.replicationGroup)
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON(data: GCounterSerialized): GCounter {
    return new GCounter(data.nodeId, undefined, data);
  }

  /**
   * Get all nodes in the replication group
   */
  getReplicationGroup(): string[] {
    return Array.from(this.replicationGroup);
  }

  /**
   * Add a node to the replication group
   */
  addNode(nodeId: string): void {
    this.replicationGroup.add(nodeId);
    if (!this.payload.has(nodeId)) {
      this.payload.set(nodeId, 0);
    }
  }

  /**
   * Get the internal payload (for testing/debugging)
   */
  getPayload(): Map<string, number> {
    return new Map(this.payload);
  }
}
