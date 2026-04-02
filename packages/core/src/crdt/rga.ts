/**
 * RGA (Replicated Growable Array) CRDT
 * A sequence CRDT that supports insert and delete operations.
 * Based on the RGA (Replicated Growable Array) algorithm with unique IDs
 * for each element and tombstones for deletion.
 */

import { BaseCRDT, type CRDTSerialized, type CRDTDelta } from "./types.js";
import type { VectorClock, VectorClockData } from "./vector-clock.js";

export interface RGAID {
  nodeId: string;
  timestamp: number;
  sequence: number;
}

export interface RGAVertex<T> {
  id: RGAID;
  element: T | null; // null for root vertex
  leftOrigin: RGAID | null; // ID of left neighbor
  deleted: boolean;
}

export interface RGADelta<T> {
  vertices: Array<RGAVertex<T>>;
  tombstones: RGAID[];
  vectorClock: VectorClockData;
}

export interface RGASerialized<T> extends CRDTSerialized {
  vertices: Array<RGAVertex<T>>;
  sequenceCounter: number;
}

export class RGA<T = unknown> extends BaseCRDT<T[], RGADelta<T>> {
  readonly type = "RGA";
  private vertices: RGAVertex<T>[];
  private tombstones: Set<string>; // Serialized IDs of deleted vertices
  private sequenceCounter: number;
  private rootId: RGAID;

  constructor(nodeId: string, initialSequence: T[] = [], initialState?: RGASerialized<T>) {
    super(nodeId, initialState?.vectorClock);

    this.rootId = { nodeId: "ROOT", timestamp: 0, sequence: 0 };
    this.vertices = [];
    this.tombstones = new Set();
    this.sequenceCounter = initialState?.sequenceCounter ?? 0;

    // Add root vertex (invisible anchor)
    this.vertices.push({
      id: this.rootId,
      element: null,
      leftOrigin: null,
      deleted: false
    });

    if (initialState?.vertices) {
      // Restore from serialized state
      for (const vertex of initialState.vertices) {
        if (vertex.id.nodeId !== "ROOT") {
          this.vertices.push(vertex);
          if (vertex.deleted) {
            this.tombstones.add(this.serializeID(vertex.id));
          }
        }
      }
      // Sort by insertion order
      this.sortVertices();
    } else {
      // Initialize with sequence
      for (const element of initialSequence) {
        this.insert(this.visibleLength(), element);
      }
    }
  }

  /**
   * Serialize an RGA ID
   */
  private serializeID(id: RGAID): string {
    return `${id.nodeId}-${id.timestamp}-${id.sequence}`;
  }

  /**
   * Create a new unique ID
   */
  private createID(): RGAID {
    return {
      nodeId: this._nodeId,
      timestamp: Date.now(),
      sequence: ++this.sequenceCounter
    };
  }

  /**
   * Find the index of a vertex by ID
   */
  private findIndexByID(id: RGAID | null): number {
    if (!id) return -1;
    const target = this.serializeID(id);
    return this.vertices.findIndex(v => this.serializeID(v.id) === target);
  }

  /**
   * Get the visible length (excluding root and tombstones)
   */
  visibleLength(): number {
    return this.vertices.filter(v =>
      v.id.nodeId !== "ROOT" && !this.tombstones.has(this.serializeID(v.id))
    ).length;
  }

  /**
   * Get the vertex at a visible position
   */
  private getVisibleVertex(position: number): RGAVertex<T> | null {
    if (position < 0) return null;

    let visibleCount = 0;
    for (const vertex of this.vertices) {
      if (vertex.id.nodeId === "ROOT") continue;
      if (!this.tombstones.has(this.serializeID(vertex.id))) {
        if (visibleCount === position) {
          return vertex;
        }
        visibleCount++;
      }
    }

    return null;
  }

  /**
   * Find the insertion position for a new vertex
   * Based on left origin and unique ID ordering
   */
  private findInsertionPosition(leftOrigin: RGAID | null, newID: RGAID): number {
    const leftIndex = this.findIndexByID(leftOrigin);

    if (leftIndex === -1) {
      // Insert at the end
      return this.vertices.length;
    }

    // Search for insertion point: after leftOrigin, respecting ID ordering
    for (let i = leftIndex + 1; i < this.vertices.length; i++) {
      const candidate = this.vertices[i]!;

      // If candidate's leftOrigin is not the same as ours, it was inserted later
      // and should come after us
      if (candidate.leftOrigin && leftOrigin &&
          this.serializeID(candidate.leftOrigin) !== this.serializeID(leftOrigin)) {
        continue;
      }

      // Compare IDs: we want to maintain a consistent order
      if (this.compareIDs(newID, candidate.id) < 0) {
        return i;
      }
    }

    return this.vertices.length;
  }

  /**
   * Compare two RGA IDs for ordering
   */
  private compareIDs(a: RGAID, b: RGAID): number {
    if (a.timestamp !== b.timestamp) {
      return a.timestamp - b.timestamp;
    }
    if (a.sequence !== b.sequence) {
      return a.sequence - b.sequence;
    }
    return a.nodeId.localeCompare(b.nodeId);
  }

  /**
   * Insert an element at a position
   */
  insert(position: number, element: T): RGAID {
    if (position < 0 || position > this.visibleLength()) {
      throw new Error(`Position ${position} out of bounds (0-${this.visibleLength()})`);
    }

    // Get the left origin (preceding visible element)
    const leftOrigin = position === 0
      ? this.rootId
      : this.getVisibleVertex(position - 1)?.id ?? this.rootId;

    const newID = this.createID();
    const insertionIndex = this.findInsertionPosition(leftOrigin, newID);

    const newVertex: RGAVertex<T> = {
      id: newID,
      element,
      leftOrigin: leftOrigin.nodeId === "ROOT" ? null : leftOrigin,
      deleted: false
    };

    this.vertices.splice(insertionIndex, 0, newVertex);
    this.incrementClock();

    this.notifyUpdate({
      type: "insert",
      data: { position, element, id: newID }
    });

    return newID;
  }

  /**
   * Remove (delete) an element at a position
   */
  remove(position: number): boolean {
    if (position < 0 || position >= this.visibleLength()) {
      return false;
    }

    const vertex = this.getVisibleVertex(position);
    if (!vertex) return false;

    // Mark as deleted (tombstone)
    vertex.deleted = true;
    this.tombstones.add(this.serializeID(vertex.id));
    this.incrementClock();

    this.notifyUpdate({
      type: "remove",
      data: { position, id: vertex.id }
    });

    return true;
  }

  /**
   * Get element at position
   */
  get(position: number): T | undefined {
    const vertex = this.getVisibleVertex(position);
    return vertex?.element ?? undefined;
  }

  /**
   * Update an element at a position
   * Note: This creates a new vertex and tombstones the old one
   */
  update(position: number, element: T): boolean {
    // First, remove the old element
    if (!this.remove(position)) {
      return false;
    }

    // Then insert the new one at the same position
    this.insert(position, element);

    return true;
  }

  /**
   * Get all visible elements as an array
   */
  value(): T[] {
    return this.vertices
      .filter(v => v.id.nodeId !== "ROOT" && !this.tombstones.has(this.serializeID(v.id)))
      .map(v => v.element!);
  }

  /**
   * Get the internal vertices array (for debugging/testing)
   */
  getVertices(): RGAVertex<T>[] {
    return [...this.vertices];
  }

  /**
   * Get all tombstones
   */
  getTombstones(): RGAID[] {
    return Array.from(this.tombstones).map(idStr => {
      const parts = idStr.split("-");
      const nodeId = parts[0]!;
      const timestamp = parseInt(parts[1] ?? "0");
      const sequence = parseInt(parts[2] ?? "0");
      return { nodeId, timestamp, sequence };
    });
  }

  /**
   * Sort vertices by causal ordering (leftOrigin then ID)
   */
  private sortVertices(): void {
    // Keep root at position 0
    const root = this.vertices[0]!;
    const rest = this.vertices.slice(1);

    rest.sort((a, b) => {
      // First sort by left origin position
      const aLeftIndex = this.findIndexByID(a.leftOrigin);
      const bLeftIndex = this.findIndexByID(b.leftOrigin);

      if (aLeftIndex !== bLeftIndex) {
        return aLeftIndex - bLeftIndex;
      }

      // If same left origin, sort by ID
      return this.compareIDs(a.id, b.id);
    });

    this.vertices = [root, ...rest];
  }

  /**
   * Merge another RGA
   */
  merge(other: RGA<T> | RGADelta<T>): void {
    let changed = false;

    const otherVertices = other instanceof RGA
      ? other.vertices
      : other.vertices;

    // Merge vertices
    for (const vertex of otherVertices) {
      if (vertex.id.nodeId === "ROOT") continue;

      const idStr = this.serializeID(vertex.id);
      const existingIndex = this.vertices.findIndex(
        v => this.serializeID(v.id) === idStr
      );

      if (existingIndex === -1) {
        // New vertex - add it
        this.vertices.push(vertex);
        changed = true;
      } else if (vertex.deleted && !this.vertices[existingIndex]!.deleted) {
        // Update deleted status
        this.vertices[existingIndex]!.deleted = true;
        this.tombstones.add(idStr);
        changed = true;
      }
    }

    // Merge tombstones
    const otherTombstones = other instanceof RGA
      ? other.tombstones
      : new Set(other.tombstones.map(id => this.serializeID(id)));

    for (const idStr of otherTombstones) {
      if (!this.tombstones.has(idStr)) {
        this.tombstones.add(idStr);

        // Mark corresponding vertex as deleted
        const vertex = this.vertices.find(v => this.serializeID(v.id) === idStr);
        if (vertex) {
          vertex.deleted = true;
        }

        changed = true;
      }
    }

    // Re-sort after merge
    if (changed) {
      this.sortVertices();
    }

    // Merge vector clocks
    if (other instanceof RGA) {
      this.vectorClock.merge(other.vectorClock);
    } else if (other.vectorClock) {
      this.vectorClock.merge(other.vectorClock);
    }

    if (changed) {
      this.notifyUpdate({
        type: "merge",
        data: { length: this.visibleLength() }
      });
    }
  }

  /**
   * Generate a delta
   */
  getDelta(since?: VectorClockData): RGADelta<T> | null {
    // For simplicity, return all non-root vertices
    // In production, filter based on vector clock
    const vertices = this.vertices.filter(v => v.id.nodeId !== "ROOT");

    if (vertices.length === 0 && this.tombstones.size === 0) {
      return null;
    }

    return {
      vertices,
      tombstones: this.getTombstones(),
      vectorClock: this.vectorClock.toObject()
    };
  }

  /**
   * Apply a delta
   */
  applyDelta(delta: RGADelta<T>): void {
    this.merge(delta);
  }

  /**
   * Create a full clone
   */
  clone(): RGA<T> {
    const cloned = new RGA<T>(this._nodeId);
    cloned.vertices = this.vertices.map(v => ({ ...v }));
    cloned.tombstones = new Set(this.tombstones);
    cloned.sequenceCounter = this.sequenceCounter;
    return cloned;
  }

  /**
   * Check equality
   */
  equals(other: RGA<T>): boolean {
    const thisValue = this.value();
    const otherValue = other.value();

    if (thisValue.length !== otherValue.length) return false;

    for (let i = 0; i < thisValue.length; i++) {
      if (thisValue[i] !== otherValue[i]) return false;
    }

    return true;
  }

  /**
   * Garbage collect tombstones
   */
  garbageCollect(): number {
    const beforeCount = this.vertices.length;

    // Remove vertices that are tombstoned and have been merged everywhere
    // For now, we keep them for correct merging
    // In production, use a more sophisticated GC strategy

    return beforeCount - this.vertices.length;
  }

  /**
   * Serialize to JSON
   */
  toJSON(): object {
    return {
      type: this.type,
      nodeId: this._nodeId,
      vectorClock: this.vectorClock.toObject(),
      vertices: this.vertices,
      sequenceCounter: this.sequenceCounter
    };
  }

  /**
   * Deserialize from JSON
   */
  static fromJSON<T>(data: RGASerialized<T>): RGA<T> {
    return new RGA<T>(data.nodeId, [], data);
  }

  /**
   * Iterate over visible elements
   */
  *[Symbol.iterator](): Iterator<T> {
    for (const element of this.value()) {
      yield element;
    }
  }
}
