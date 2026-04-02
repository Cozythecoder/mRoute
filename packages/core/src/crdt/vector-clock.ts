/**
 * Vector Clock implementation for causal ordering in distributed systems.
 * Used by CRDTs to track causality and resolve conflicts.
 */

export interface VectorClockData {
  [nodeId: string]: number;
}

export class VectorClock {
  private clock: Map<string, number>;
  private nodeId: string;

  constructor(nodeId: string, initialClock?: VectorClockData) {
    this.nodeId = nodeId;
    this.clock = new Map();

    if (initialClock) {
      for (const [id, time] of Object.entries(initialClock)) {
        this.clock.set(id, time);
      }
    }

    // Ensure this node has an entry
    if (!this.clock.has(nodeId)) {
      this.clock.set(nodeId, 0);
    }
  }

  /**
   * Get the clock value for a specific node
   */
  get(nodeId: string): number {
    return this.clock.get(nodeId) ?? 0;
  }

  /**
   * Increment the clock for the current node
   */
  increment(): void {
    const current = this.clock.get(this.nodeId) ?? 0;
    this.clock.set(this.nodeId, current + 1);
  }

  /**
   * Get the local node ID
   */
  getNodeId(): string {
    return this.nodeId;
  }

  /**
   * Merge another vector clock into this one
   * Takes the maximum value for each node
   */
  merge(other: VectorClock | VectorClockData): void {
    const otherClock = other instanceof VectorClock ? other.toMap() : new Map(Object.entries(other));

    for (const [nodeId, time] of otherClock.entries()) {
      const current = this.clock.get(nodeId) ?? 0;
      if (time > current) {
        this.clock.set(nodeId, time);
      }
    }
  }

  /**
   * Check if this clock is causally before another clock
   */
  isBefore(other: VectorClock | VectorClockData): boolean {
    const otherClock = other instanceof VectorClock ? other.toMap() : new Map(Object.entries(other));
    let allLessOrEqual = true;
    let atLeastOneLess = false;

    // Check all entries in this clock
    for (const [nodeId, time] of this.clock.entries()) {
      const otherTime = otherClock.get(nodeId) ?? 0;
      if (time > otherTime) {
        allLessOrEqual = false;
        break;
      }
      if (time < otherTime) {
        atLeastOneLess = true;
      }
    }

    // Check for entries in other clock not in this clock
    if (allLessOrEqual) {
      for (const [nodeId, time] of otherClock.entries()) {
        if (!this.clock.has(nodeId) && time > 0) {
          atLeastOneLess = true;
          break;
        }
      }
    }

    return allLessOrEqual && atLeastOneLess;
  }

  /**
   * Check if this clock is causally after another clock
   */
  isAfter(other: VectorClock | VectorClockData): boolean {
    const otherClock = other instanceof VectorClock ? other.toMap() : new Map(Object.entries(other));
    let allGreaterOrEqual = true;
    let atLeastOneGreater = false;

    // Check all entries in other clock
    for (const [nodeId, time] of otherClock.entries()) {
      const thisTime = this.clock.get(nodeId) ?? 0;
      if (time > thisTime) {
        allGreaterOrEqual = false;
        break;
      }
      if (thisTime > time) {
        atLeastOneGreater = true;
      }
    }

    // Check for entries in this clock not in other clock
    if (allGreaterOrEqual) {
      for (const [nodeId, time] of this.clock.entries()) {
        if (!otherClock.has(nodeId) && time > 0) {
          atLeastOneGreater = true;
          break;
        }
      }
    }

    return allGreaterOrEqual && atLeastOneGreater;
  }

  /**
   * Check if two clocks are concurrent (neither is before the other)
   */
  isConcurrentWith(other: VectorClock | VectorClockData): boolean {
    return !this.isBefore(other) && !this.isAfter(other) && !this.equals(other);
  }

  /**
   * Check if two clocks are equal
   */
  equals(other: VectorClock | VectorClockData): boolean {
    const otherClock = other instanceof VectorClock ? other.toMap() : new Map(Object.entries(other));

    if (this.clock.size !== otherClock.size) {
      return false;
    }

    for (const [nodeId, time] of this.clock.entries()) {
      if (otherClock.get(nodeId) !== time) {
        return false;
      }
    }

    return true;
  }

  /**
   * Compare two clocks
   * Returns: -1 (before), 0 (equal), 1 (after), or null (concurrent)
   */
  compare(other: VectorClock | VectorClockData): -1 | 0 | 1 | null {
    if (this.equals(other)) return 0;
    if (this.isBefore(other)) return -1;
    if (this.isAfter(other)) return 1;
    return null; // concurrent
  }

  /**
   * Create a copy of this vector clock
   */
  clone(): VectorClock {
    return new VectorClock(this.nodeId, this.toObject());
  }

  /**
   * Convert to a plain object
   */
  toObject(): VectorClockData {
    const result: VectorClockData = {};
    for (const [nodeId, time] of this.clock.entries()) {
      result[nodeId] = time;
    }
    return result;
  }

  /**
   * Convert to a Map
   */
  toMap(): Map<string, number> {
    return new Map(this.clock);
  }

  /**
   * Get the sum of all clock values (useful for rough comparison)
   */
  getTotal(): number {
    return Array.from(this.clock.values()).reduce((sum, val) => sum + val, 0);
  }

  /**
   * Serialize to JSON string
   */
  toJSON(): string {
    return JSON.stringify({
      nodeId: this.nodeId,
      clock: this.toObject()
    });
  }

  /**
   * Deserialize from JSON string
   */
  static fromJSON(json: string): VectorClock {
    const data = JSON.parse(json);
    return new VectorClock(data.nodeId, data.clock);
  }
}

/**
 * Hybrid Logical Clock - combines physical timestamps with vector clocks
 * for better performance in distributed systems
 */
export class HybridLogicalClock {
  private physicalTime: number;
  private logicalCounter: number;
  private nodeId: string;

  constructor(nodeId: string, physicalTime?: number, logicalCounter?: number) {
    this.nodeId = nodeId;
    this.physicalTime = physicalTime ?? Date.now();
    this.logicalCounter = logicalCounter ?? 0;
  }

  /**
   * Generate a new timestamp
   */
  now(): { physical: number; logical: number; nodeId: string } {
    const currentPhysical = Date.now();

    if (currentPhysical > this.physicalTime) {
      this.physicalTime = currentPhysical;
      this.logicalCounter = 0;
    } else {
      this.logicalCounter++;
    }

    return {
      physical: this.physicalTime,
      logical: this.logicalCounter,
      nodeId: this.nodeId
    };
  }

  /**
   * Update clock based on received timestamp
   */
  update(received: { physical: number; logical: number; nodeId: string }): void {
    const currentPhysical = Date.now();

    if (currentPhysical > this.physicalTime && currentPhysical > received.physical) {
      this.physicalTime = currentPhysical;
      this.logicalCounter = 0;
    } else if (received.physical > this.physicalTime) {
      this.physicalTime = received.physical;
      this.logicalCounter = received.logical + 1;
    } else if (received.physical === this.physicalTime) {
      this.logicalCounter = Math.max(this.logicalCounter, received.logical) + 1;
    }
  }

  /**
   * Compare two HLC timestamps
   */
  static compare(
    a: { physical: number; logical: number; nodeId: string },
    b: { physical: number; logical: number; nodeId: string }
  ): number {
    if (a.physical !== b.physical) {
      return a.physical - b.physical;
    }
    if (a.logical !== b.logical) {
      return a.logical - b.logical;
    }
    return a.nodeId.localeCompare(b.nodeId);
  }
}
