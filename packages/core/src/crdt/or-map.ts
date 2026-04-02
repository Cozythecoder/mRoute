/**
 * OR-Map (Observed-Remove Map) CRDT
 * A map where keys can be added and removed, and values are CRDTs.
 * Combines OR-Set semantics for keys with nested CRDT values.
 */

import { ORSet, type ORSetDelta, type TagInfo } from "./or-set.js";
import { BaseCRDT, type ICRDT, type CRDTSerialized } from "./types.js";
import type { VectorClockData } from "./vector-clock.js";

export interface ORMapEntry<T> {
  key: string;
  value: ICRDT<T, unknown>;
  tag: string;
}

export interface ORMapDelta<V> {
  keys: ORSetDelta;
  values: Array<{ key: string; value: unknown; tag: string }>;
  vectorClock: VectorClockData;
}

export interface ORMapSerialized<V> extends CRDTSerialized {
  entries: Array<{ key: string; value: CRDTSerialized; tag: string }>;
  valueType: string;
}

export class ORMap<V, T extends ICRDT<V, unknown> = ICRDT<V, unknown>> extends BaseCRDT<Map<string, V>, ORMapDelta<V>> {
  readonly type = "OR_MAP";
  private keys: ORSet<string>; // OR-Set for tracking keys with tombstones
  private values: Map<string, T>; // key -> CRDT value
  private valueFactory: (nodeId: string) => T;

  constructor(
    nodeId: string,
    valueFactory: (nodeId: string) => T,
    initialState?: ORMapSerialized<V>
  ) {
    super(nodeId, initialState?.vectorClock);

    this.valueFactory = valueFactory;
    this.keys = new ORSet<string>(nodeId);
    this.values = new Map();

    // Restore initial state
    if (initialState?.entries) {
      for (const { key, value, tag } of initialState.entries) {
        this.keys.add(key); // This will generate a new tag
        const restoredValue = this.valueFactory(nodeId);
        // Note: Value restoration would need proper deserialization
        this.values.set(key, restoredValue);
      }
    }

    // Subscribe to key set updates
    this.keys.onUpdate((event) => {
      this.notifyUpdate({
        type: event.type === "add" ? "add" : "remove",
        data: event.data
      });
    });
  }

  /**
   * Set a key-value pair
   * If the key exists, merges the values. If not, creates a new entry.
   */
  set(key: string, value: V): void {
    if (!this.keys.has(key)) {
      // New key - add to OR-Set
      this.keys.add(key);
      const newValue = this.valueFactory(this._nodeId);
      // Set initial value
      if ("set" in newValue && typeof newValue.set === "function") {
        (newValue as unknown as { set: (v: V) => void }).set(value);
      }
      this.values.set(key, newValue);
    } else {
      // Existing key - merge with current value
      const existingValue = this.values.get(key)!;
      if ("merge" in existingValue && typeof existingValue.merge === "function") {
        // For CRDT values, we would need proper delta handling
        // This is simplified
      }
    }

    this.incrementClock();

    this.notifyUpdate({
      type: "set",
      data: { key, value }
    });
  }

  /**
   * Get the value for a key
   */
  get(key: string): V | undefined {
    if (!this.keys.has(key)) {
      return undefined;
    }

    const valueCRDT = this.values.get(key);
    return valueCRDT?.value();
  }

  /**
   * Get the CRDT value for a key (for advanced operations)
   */
  getValueCRDT(key: string): T | undefined {
    if (!this.keys.has(key)) {
      return undefined;
    }
    return this.values.get(key);
  }

  /**
   * Check if a key exists (and is not tombstoned)
   */
  has(key: string): boolean {
    return this.keys.has(key);
  }

  /**
   * Remove a key
   */
  delete(key: string): boolean {
    if (!this.keys.has(key)) {
      return false;
    }

    // Remove from OR-Set (adds tags to tombstones)
    this.keys.remove(key);

    // Note: We keep the value in values map for potential concurrent updates
    // Garbage collection can clean it up later

    this.incrementClock();

    this.notifyUpdate({
      type: "remove",
      data: { key }
    });

    return true;
  }

  /**
   * Get all key-value pairs (excluding tombstoned keys)
   */
  value(): Map<string, V> {
    const result = new Map<string, V>();

    for (const key of this.keys.value()) {
      const valueCRDT = this.values.get(key);
      if (valueCRDT) {
        result.set(key, valueCRDT.value());
      }
    }

    return result;
  }

  /**
   * Get all keys
   */
  keysSet(): Set<string> {
    return this.keys.value();
  }

  /**
   * Get the number of entries
   */
  size(): number {
    return this.keys.value().size;
  }

  /**
   * Garbage collect removed entries
   */
  garbageCollect(): number {
    const activeKeys = this.keys.value();
    let removedCount = 0;

    for (const key of this.values.keys()) {
      if (!activeKeys.has(key)) {
        // Check if key has been tombstoned for long enough
        const tags = this.keys.getTags(key);
        if (tags && tags.every(tag => this.keys.isTombstoned(tag))) {
          this.values.delete(key);
          removedCount++;
        }
      }
    }

    return removedCount;
  }

  /**
   * Merge another OR-Map or delta
   */
  merge(other: ORMap<V, T> | ORMapDelta<V>): void {
    let changed = false;

    // Get the data to merge
    if (other instanceof ORMap) {
      // Merge keys OR-Set
      this.keys.merge(other.keys);

      // Merge values
      for (const key of other.keys.value()) {
        const otherValue = other.values.get(key);
        if (!otherValue) continue;

        if (!this.values.has(key)) {
          this.values.set(key, otherValue.clone() as T);
          changed = true;
        } else {
          const thisValue = this.values.get(key)!;
          thisValue.merge(otherValue);
          changed = true;
        }
      }

      this.vectorClock.merge(other.vectorClock);
    } else {
      // Merge delta
      if (other.keys) {
        this.keys.applyDelta(other.keys);
      }

      if (other.values) {
        for (const { key, value } of other.values) {
          if (!this.values.has(key)) {
            const newValue = this.valueFactory(this._nodeId);
            newValue.applyDelta(value);
            this.values.set(key, newValue);
          } else {
            const existingValue = this.values.get(key)!;
            existingValue.applyDelta(value);
          }
        }
      }

      if (other.vectorClock) {
        this.vectorClock.merge(other.vectorClock);
      }

      changed = true;
    }

    if (changed) {
      this.notifyUpdate({
        type: "merge",
        data: { size: this.size() }
      });
    }
  }

  /**
   * Generate a delta
   */
  getDelta(since?: VectorClockData): ORMapDelta<V> | null {
    const keysDelta = this.keys.getDelta(since);

    const valuesDelta = Array.from(this.keys.value()).map(key => {
      const valueCRDT = this.values.get(key);
      return {
        key,
        value: valueCRDT?.getDelta?.(since) ?? valueCRDT?.value(),
        tag: this.keys.getTags(key)?.[0] ?? ""
      };
    });

    return {
      keys: keysDelta ?? { elements: [], tombstones: [], vectorClock: {} },
      values: valuesDelta,
      vectorClock: this.vectorClock.toObject()
    };
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: ORMapDelta<V>): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): ORMap<V, T> {
    const cloned = new ORMap<V, T>(this._nodeId, this.valueFactory);

    cloned.keys = this.keys.clone();

    for (const [key, value] of this.values) {
      cloned.values.set(key, value.clone() as T);
    }

    return cloned;
  }

  /**
   * Check equality
   */
  equals(other: ORMap<V, T>): boolean {
    if (!this.keys.equals(other.keys)) return false;

    const thisValue = this.value();
    const otherValue = other.value();

    if (thisValue.size !== otherValue.size) return false;

    for (const [key, value] of thisValue) {
      if (otherValue.get(key) !== value) return false;
    }

    return true;
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    const entries = Array.from(this.keys.value()).map(key => {
      const value = this.values.get(key);
      return {
        key,
        value: value?.toJSON?.() ?? value?.value?.(),
        tag: this.keys.getTags(key)?.[0] ?? ""
      };
    });

    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      entries,
      valueType: this.valueFactory(this._nodeId).type
    };
  }

  /**
   * Iterate over entries
   */
  *[Symbol.iterator](): Iterator<[string, V]> {
    for (const [key, value] of this.value()) {
      yield [key, value];
    }
  }
}

/**
 * Type-safe helper for creating OR-Maps with specific value types
 */
export function createORMap<V, T extends ICRDT<V, unknown>>(
  nodeId: string,
  valueFactory: (nodeId: string) => T
): ORMap<V, T> {
  return new ORMap<V, T>(nodeId, valueFactory);
}
