/**
 * OR-Set (Observed-Remove Set) CRDT with tombstones
 * A set that supports add and remove operations with observed-remove semantics.
 * When an element is removed, all observed tags are added to a tombstone set.
 * Elements can be re-added after removal with new unique tags.
 */

import { BaseCRDT, type CRDTSerialized, type CRDTDelta } from "./types.js";
import type { VectorClockData } from "./vector-clock.js";

export interface TagInfo {
  tag: string;
  nodeId: string;
  timestamp: number;
}

export interface ORSetDelta {
  elements: Array<{ element: unknown; tags: TagInfo[] }>;
  tombstones: TagInfo[];
  vectorClock: VectorClockData;
}

export interface ORSetSerialized extends CRDTSerialized {
  elements: Array<{ element: unknown; tags: TagInfo[] }>;
  tombstones: TagInfo[];
  tagCounter: number;
}

export class ORSet<T = unknown> extends BaseCRDT<Set<T>, ORSetDelta> {
  readonly type = "OR_SET";
  private elements: Map<T, Set<string>>; // element -> Set of tags
  private tombstones: Map<string, TagInfo>; // tag -> tag info
  private tagCounter: number;

  constructor(nodeId: string, initialState?: ORSetSerialized) {
    super(nodeId, initialState?.vectorClock);

    this.elements = new Map();
    this.tombstones = new Map();
    this.tagCounter = initialState?.tagCounter ?? 0;

    // Restore initial state
    if (initialState?.elements) {
      for (const { element, tags } of initialState.elements) {
        this.elements.set(element as T, new Set(tags.map(t => t.tag)));
      }
    }

    if (initialState?.tombstones) {
      for (const tagInfo of initialState.tombstones) {
        this.tombstones.set(tagInfo.tag, tagInfo);
      }
    }
  }

  /**
   * Generate a unique tag for an element
   */
  private generateTag(): string {
    return `${this._nodeId}-${Date.now()}-${++this.tagCounter}`;
  }

  /**
   * Add an element to the set
   * Returns the tag assigned to the element
   */
  add(element: T): string {
    const tag = this.generateTag();

    if (!this.elements.has(element)) {
      this.elements.set(element, new Set());
    }

    this.elements.get(element)!.add(tag);
    this.incrementClock();

    this.notifyUpdate({
      type: "add",
      data: { element, tag }
    });

    return tag;
  }

  /**
   * Remove an element from the set
   * All tags for the element are moved to tombstones
   */
  remove(element: T): boolean {
    if (!this.elements.has(element)) {
      return false;
    }

    const tags = this.elements.get(element)!;
    const removedTags: string[] = [];

    for (const tag of tags) {
      const tagInfo: TagInfo = {
        tag,
        nodeId: this._nodeId,
        timestamp: Date.now()
      };
      this.tombstones.set(tag, tagInfo);
      removedTags.push(tag);
    }

    // Remove element from elements map (but tombstones track the removal)
    this.elements.delete(element);
    this.incrementClock();

    this.notifyUpdate({
      type: "remove",
      data: { element, removedTags }
    });

    return true;
  }

  /**
   * Check if an element is in the set
   * An element is present if it has at least one non-tombstoned tag
   */
  has(element: T): boolean {
    if (!this.elements.has(element)) {
      return false;
    }

    const tags = this.elements.get(element)!;

    // Element is present if it has at least one non-tombstoned tag
    for (const tag of tags) {
      if (!this.tombstones.has(tag)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get all elements in the set (excluding tombstoned)
   */
  value(): Set<T> {
    const result = new Set<T>();

    for (const [element, tags] of this.elements) {
      // Include element if it has at least one non-tombstoned tag
      for (const tag of tags) {
        if (!this.tombstones.has(tag)) {
          result.add(element);
          break;
        }
      }
    }

    return result;
  }

  /**
   * Get the size of the set (number of visible elements)
   */
  size(): number {
    return this.value().size;
  }

  /**
   * Get all tags for an element (including tombstoned)
   */
  getTags(element: T): string[] | undefined {
    const tags = this.elements.get(element);
    return tags ? Array.from(tags) : undefined;
  }

  /**
   * Check if a specific tag is tombstoned
   */
  isTombstoned(tag: string): boolean {
    return this.tombstones.has(tag);
  }

  /**
   * Get all tombstones
   */
  getTombstones(): TagInfo[] {
    return Array.from(this.tombstones.values());
  }

  /**
   * Clear all tombstones (garbage collection)
   * Only removes tombstones for elements that no longer exist
   */
  garbageCollectTombstones(): number {
    const beforeCount = this.tombstones.size;
    const activeTags = new Set<string>();

    // Collect all active tags
    for (const tags of this.elements.values()) {
      for (const tag of tags) {
        activeTags.add(tag);
      }
    }

    // Remove tombstones for tags that don't exist anymore
    for (const tag of this.tombstones.keys()) {
      if (!activeTags.has(tag)) {
        this.tombstones.delete(tag);
      }
    }

    return beforeCount - this.tombstones.size;
  }

  /**
   * Merge another OR-Set or delta
   */
  merge(other: ORSet<T> | ORSetDelta): void {
    let changed = false;

    // Get the data to merge
    const otherElements = other instanceof ORSet
      ? other.elements
      : new Map(other.elements.map(e => [e.element as T, new Set(e.tags.map(t => t.tag))]));

    const otherTombstones = other instanceof ORSet
      ? other.tombstones
      : new Map(other.tombstones.map(t => [t.tag, t]));

    // Merge elements and their tags
    for (const [element, otherTags] of otherElements) {
      if (!this.elements.has(element)) {
        this.elements.set(element, new Set());
      }

      const currentTags = this.elements.get(element)!;

      for (const tag of otherTags) {
        if (!currentTags.has(tag)) {
          currentTags.add(tag);
          changed = true;
        }
      }
    }

    // Merge tombstones
    for (const [tag, tagInfo] of otherTombstones) {
      if (!this.tombstones.has(tag)) {
        this.tombstones.set(tag, tagInfo);
        changed = true;
      }
    }

    // Merge vector clocks
    if (other instanceof ORSet) {
      this.vectorClock.merge(other.vectorClock);
    } else if (other.vectorClock) {
      this.vectorClock.merge(other.vectorClock);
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
  getDelta(since?: VectorClockData): ORSetDelta | null {
    // For simplicity, we return the full state
    // In production, you'd filter based on vector clock
    const elements: Array<{ element: T; tags: TagInfo[] }> = [];

    for (const [element, tags] of this.elements) {
      const tagInfos: TagInfo[] = Array.from(tags).map(tag => {
        const existing = this.tombstones.get(tag);
        return existing ?? {
          tag,
          nodeId: this._nodeId,
          timestamp: Date.now()
        };
      });

      elements.push({ element, tags: tagInfos });
    }

    if (elements.length === 0 && this.tombstones.size === 0) {
      return null;
    }

    return {
      elements,
      tombstones: Array.from(this.tombstones.values()),
      vectorClock: this.vectorClock.toObject()
    };
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: ORSetDelta): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): ORSet<T> {
    const serialized = this.toJSON() as ORSetSerialized;
    return new ORSet<T>(this._nodeId, serialized);
  }

  /**
   * Check equality
   */
  equals(other: ORSet<T>): boolean {
    const thisValue = this.value();
    const otherValue = other.value();

    if (thisValue.size !== otherValue.size) return false;

    for (const elem of thisValue) {
      if (!otherValue.has(elem)) return false;
    }

    return this.tombstones.size === other.tombstones.size &&
           Array.from(this.tombstones.keys()).every(tag => other.tombstones.has(tag));
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    const elements: Array<{ element: T; tags: TagInfo[] }> = [];

    for (const [element, tags] of this.elements) {
      const tagInfos: TagInfo[] = Array.from(tags).map(tag => {
        const existing = this.tombstones.get(tag);
        return existing ?? {
          tag,
          nodeId: this._nodeId,
          timestamp: Date.now()
        };
      });

      elements.push({ element, tags: tagInfos });
    }

    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      elements,
      tombstones: Array.from(this.tombstones.values()),
      tagCounter: this.tagCounter
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON<T>(data: ORSetSerialized): ORSet<T> {
    return new ORSet<T>(data.nodeId, data);
  }

  /**
   * Iterate over elements
   */
  *[Symbol.iterator](): Iterator<T> {
    for (const element of this.value()) {
      yield element;
    }
  }
}
