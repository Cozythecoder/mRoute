/**
 * LWW-Register (Last-Write-Wins Register) CRDT
 * A register that holds a single value. When merging, the value with the
 * highest timestamp wins. If timestamps are equal, node IDs are compared.
 */

import { BaseCRDT, type ICRDT, type CRDTSerialized } from "./types.js";
import type { VectorClock, VectorClockData } from "./vector-clock.js";

export interface LWWRegisterDelta<T = unknown> {
  value: T;
  timestamp: number;
  nodeId: string;
  vectorClock: VectorClockData;
}

export interface LWWRegisterSerialized<T = unknown> extends CRDTSerialized {
  value: T | null;
  timestamp: number;
}

export class LWWRegister<T = unknown> extends BaseCRDT<T | null, LWWRegisterDelta<T>> {
  readonly type = "LWW_REGISTER";
  private _value: T | null;
  private _timestamp: number;

  constructor(nodeId: string, initialValue: T | null = null) {
    super(nodeId);
    this._value = initialValue;
    this._timestamp = initialValue !== null ? Date.now() : 0;
  }

  /**
   * Set a new value
   */
  set(newValue: T, timestamp?: number): void {
    const ts = timestamp ?? Date.now();

    // Only update if this write wins
    if (this.shouldUpdate(ts, this._nodeId)) {
      const oldValue = this._value;
      this._value = newValue;
      this._timestamp = ts;
      this.incrementClock();

      this.notifyUpdate({
        type: "set",
        data: { oldValue, newValue, timestamp: ts }
      });
    }
  }

  /**
   * Get the current value
   */
  valueOf(): T | null {
    return this._value;
  }

  /**
   * Get the current value (implements ICRDT interface)
   */
  value(): T | null {
    return this._value;
  }

  /**
   * Check if a new write should update the register
   */
  private shouldUpdate(newTimestamp: number, newNodeId: string): boolean {
    if (newTimestamp > this._timestamp) {
      return true;
    }
    if (newTimestamp === this._timestamp) {
      // Tie-breaker: higher node ID wins
      return newNodeId > this._nodeId;
    }
    return false;
  }

  /**
   * Get the current timestamp
   */
  getTimestamp(): number {
    return this._timestamp;
  }

  /**
   * Merge another LWW-Register or delta
   */
  merge(other: LWWRegister<T> | LWWRegisterDelta<T>): void {
    const otherTimestamp = other instanceof LWWRegister
      ? other._timestamp
      : other.timestamp;

    const otherNodeId = other instanceof LWWRegister
      ? other._nodeId
      : other.nodeId;

    const otherValue = other instanceof LWWRegister
      ? other._value
      : other.value;

    // Check if other value wins
    if (otherTimestamp > this._timestamp ||
        (otherTimestamp === this._timestamp && otherNodeId > this._nodeId)) {
      const oldValue = this._value;
      this._value = otherValue;
      this._timestamp = otherTimestamp;

      // Merge vector clocks
      if (other instanceof LWWRegister) {
        this.vectorClock.merge(other.vectorClock);
      } else if (other.vectorClock) {
        this.vectorClock.merge(other.vectorClock);
      }

      this.notifyUpdate({
        type: "merge",
        data: { oldValue, newValue: this._value }
      });
    } else {
      // Still merge the vector clock
      if (other instanceof LWWRegister) {
        this.vectorClock.merge(other.vectorClock);
      } else if (other.vectorClock) {
        this.vectorClock.merge(other.vectorClock);
      }
    }
  }

  /**
   * Generate a delta
   */
  getDelta(_since?: VectorClockData): LWWRegisterDelta<T> | null {
    return {
      value: this._value!,
      timestamp: this._timestamp,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject()
    };
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: LWWRegisterDelta<T>): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): LWWRegister<T> {
    const cloned = new LWWRegister<T>(this._nodeId, this._value);
    cloned._timestamp = this._timestamp;
    return cloned;
  }

  /**
   * Check equality
   */
  equals(other: ICRDT<T | null, LWWRegisterDelta<T>>): boolean {
    if (!(other instanceof LWWRegister)) return false;
    return this._timestamp === other._timestamp &&
           this._nodeId === other._nodeId &&
           this._value === other._value;
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      value: this._value,
      timestamp: this._timestamp
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON<T>(data: LWWRegisterSerialized<T>): LWWRegister<T> {
    const register = new LWWRegister<T>(data.nodeId, data.value);
    register._timestamp = data.timestamp;
    return register;
  }
}

/**
 * Multi-Value Register (MV-Register)
 * Keeps all values that are not causally dominated, allowing for
 * concurrent writes to coexist
 */
export interface MVRegisterEntry<T> {
  value: T;
  timestamp: number;
  nodeId: string;
  vectorClock: VectorClockData;
}

export class MVRegister<T = unknown> extends BaseCRDT<T[], MVRegisterEntry<T>[]> {
  readonly type = "MV_REGISTER";
  private entries: Map<string, MVRegisterEntry<T>>; // key = nodeId-timestamp

  constructor(nodeId: string) {
    super(nodeId);
    this.entries = new Map();
  }

  /**
   * Set a value (creates a new entry)
   */
  set(value: T): void {
    const timestamp = Date.now();
    const key = `${this._nodeId}-${timestamp}`;
    const entry: MVRegisterEntry<T> = {
      value,
      timestamp,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject()
    };

    this.entries.set(key, entry);
    this.incrementClock();

    this.notifyUpdate({
      type: "set",
      data: entry
    });
  }

  /**
   * Get all values that are not causally dominated
   */
  value(): T[] {
    return this.getEntries().map(e => e.value);
  }

  /**
   * Get all entries
   */
  getEntries(): MVRegisterEntry<T>[] {
    return Array.from(this.entries.values());
  }

  /**
   * Clear all entries (should only be called after causal merge)
   */
  clear(): void {
    this.entries.clear();
    this.incrementClock();
  }

  /**
   * Merge another MV-Register or entries
   */
  merge(other: MVRegister<T> | MVRegisterEntry<T>[]): void {
    const otherEntries = other instanceof MVRegister
      ? other.entries
      : new Map(other.map(e => [`${e.nodeId}-${e.timestamp}`, e]));

    let changed = false;

    for (const [key, entry] of otherEntries) {
      if (!this.entries.has(key)) {
        this.entries.set(key, entry);
        changed = true;
      }
    }

    // Remove entries that are causally dominated by others
    this.removeDominatedEntries();

    if (other instanceof MVRegister) {
      this.vectorClock.merge(other.vectorClock);
    }

    if (changed) {
      this.notifyUpdate({
        type: "merge",
        data: this.value()
      });
    }
  }

  /**
   * Remove entries that are causally dominated by others
   */
  private removeDominatedEntries(): void {
    const entries = Array.from(this.entries.values());
    const toRemove: string[] = [];

    for (let i = 0; i < entries.length; i++) {
      for (let j = 0; j < entries.length; j++) {
        if (i !== j) {
          const a = entries[i]!;
          const b = entries[j]!;

          // If b's vector clock dominates a's, remove a
          if (this.isDominated(a.vectorClock, b.vectorClock)) {
            toRemove.push(`${a.nodeId}-${a.timestamp}`);
          }
        }
      }
    }

    for (const key of toRemove) {
      this.entries.delete(key);
    }
  }

  /**
   * Check if vector clock a is dominated by b
   */
  private isDominated(a: VectorClockData, b: VectorClockData): boolean {
    let allLessOrEqual = true;
    let atLeastOneLess = false;

    for (const [node, time] of Object.entries(a)) {
      const bTime = b[node] ?? 0;
      if (time > bTime) {
        allLessOrEqual = false;
        break;
      }
      if (time < bTime) {
        atLeastOneLess = true;
      }
    }

    // Check for entries in b not in a
    for (const [node, time] of Object.entries(b)) {
      const aTime = a[node] ?? 0;
      if (!a[node] && time > 0) {
        atLeastOneLess = true;
      }
    }

    return allLessOrEqual && atLeastOneLess;
  }

  /**
   * Generate a delta
   */
  getDelta(_since?: VectorClockData): MVRegisterEntry<T>[] | null {
    return this.getEntries();
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: MVRegisterEntry<T>[]): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): MVRegister<T> {
    const cloned = new MVRegister<T>(this._nodeId);
    cloned.entries = new Map(this.entries);
    return cloned;
  }

  /**
   * Check equality
   */
  equals(other: MVRegister<T>): boolean {
    if (this.entries.size !== other.entries.size) return false;

    for (const [key, entry] of this.entries) {
      const otherEntry = other.entries.get(key);
      if (!otherEntry) return false;
      if (entry.timestamp !== otherEntry.timestamp) return false;
      if (entry.value !== otherEntry.value) return false;
    }

    return true;
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      entries: Array.from(this.entries.values())
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON<T>(data: { nodeId: string; entries: MVRegisterEntry<T>[] }): MVRegister<T> {
    const register = new MVRegister<T>(data.nodeId);
    for (const entry of data.entries) {
      const key = `${entry.nodeId}-${entry.timestamp}`;
      register.entries.set(key, entry);
    }
    return register;
  }
}
