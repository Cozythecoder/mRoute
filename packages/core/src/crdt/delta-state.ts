/**
 * Delta-State CRDT Synchronization Framework
 * Implements efficient delta-based synchronization for CRDTs,
 * including delta buffering, causal ordering, and garbage collection.
 */

import type { ICRDT, CRDTDelta, CRDTUpdateEvent, CRDTSyncOptions } from "./types.js";
import { VectorClock, type VectorClockData } from "./vector-clock.js";

/**
 * Buffered delta entry with metadata
 */
export interface BufferedDelta<T = unknown> {
  delta: CRDTDelta<T>;
  timestamp: number;
  vectorClock: VectorClock;
  size: number; // Estimated size in bytes
}

/**
 * Delta state manager for a single CRDT
 */
export class DeltaStateManager<T, D = unknown> {
  private crdt: ICRDT<T, D>;
  private deltaBuffer: BufferedDelta<D>[];
  private lastSyncVectors: Map<string, VectorClock>; // peer -> vector clock
  private options: Required<CRDTSyncOptions>;
  private gcTimer?: ReturnType<typeof setInterval>;

  constructor(crdt: ICRDT<T, D>, options: CRDTSyncOptions = {}) {
    this.crdt = crdt;
    this.deltaBuffer = [];
    this.lastSyncVectors = new Map();

    this.options = {
      maxDeltaBuffer: options.maxDeltaBuffer ?? 1000,
      deltaTTL: options.deltaTTL ?? 24 * 60 * 60 * 1000, // 24 hours
      autoGC: options.autoGC ?? true,
      gcInterval: options.gcInterval ?? 5 * 60 * 1000 // 5 minutes
    };

    // Subscribe to CRDT updates to buffer deltas
    this.crdt.onUpdate((event) => {
      this.handleUpdate(event);
    });

    // Start GC if enabled
    if (this.options.autoGC) {
      this.startGarbageCollection();
    }
  }

  /**
   * Handle CRDT update events
   */
  private handleUpdate(event: CRDTUpdateEvent): void {
    // Generate delta for this update
    const delta = this.crdt.getDelta();
    if (delta) {
      this.addDelta(delta as D);
    }
  }

  /**
   * Add a delta to the buffer
   */
  addDelta(delta: D): void {
    const now = Date.now();
    const vectorClock = this.crdt.getVectorClock();

    // Estimate size (simplified)
    const size = JSON.stringify(delta).length;

    const entry: BufferedDelta<D> = {
      delta: delta as unknown as CRDTDelta<D>,
      timestamp: now,
      vectorClock: vectorClock.clone(),
      size
    };

    this.deltaBuffer.push(entry);

    // Trim buffer if it exceeds max size
    this.trimBuffer();
  }

  /**
   * Trim the delta buffer to max size
   */
  private trimBuffer(): void {
    if (this.deltaBuffer.length <= this.options.maxDeltaBuffer) {
      return;
    }

    // Remove oldest entries
    const toRemove = this.deltaBuffer.length - this.options.maxDeltaBuffer;
    this.deltaBuffer.splice(0, toRemove);
  }

  /**
   * Get deltas since the last sync with a peer
   */
  getDeltasForPeer(peerId: string): D[] {
    const lastSync = this.lastSyncVectors.get(peerId);

    if (!lastSync) {
      // No previous sync - return full state as delta
      const fullDelta = this.crdt.getDelta();
      return fullDelta ? [fullDelta] : [];
    }

    // Filter deltas that are after the last sync
    const deltas = this.deltaBuffer
      .filter(entry => entry.vectorClock.isAfter(lastSync))
      .map(entry => entry.delta as unknown as D);

    return deltas;
  }

  /**
   * Get deltas since a specific vector clock
   */
  getDeltasSince(since: VectorClockData): D[] {
    const sinceClock = new VectorClock(this.crdt.nodeId, since);

    return this.deltaBuffer
      .filter(entry => entry.vectorClock.isAfter(sinceClock))
      .map(entry => entry.delta as unknown as D);
  }

  /**
   * Record a successful sync with a peer
   */
  recordSync(peerId: string): void {
    this.lastSyncVectors.set(peerId, this.crdt.getVectorClock());
  }

  /**
   * Record sync with a specific vector clock
   */
  recordSyncWithClock(peerId: string, clock: VectorClock): void {
    this.lastSyncVectors.set(peerId, clock.clone());
  }

  /**
   * Apply deltas from a peer
   */
  applyDeltas(deltas: D[]): void {
    // Sort deltas by vector clock to ensure causal ordering
    const sortedDeltas = this.sortDeltasByCausalOrder(deltas);

    for (const delta of sortedDeltas) {
      this.crdt.applyDelta(delta);
    }
  }

  /**
   * Sort deltas by causal order (vector clock comparison)
   */
  private sortDeltasByCausalOrder(deltas: D[]): D[] {
    return deltas.sort((a, b) => {
      const deltaA = a as unknown as CRDTDelta<D>;
      const deltaB = b as unknown as CRDTDelta<D>;

      const clockA = new VectorClock(this.crdt.nodeId, deltaA.vectorClock);
      const clockB = new VectorClock(this.crdt.nodeId, deltaB.vectorClock);

      if (clockA.isBefore(clockB)) return -1;
      if (clockA.isAfter(clockB)) return 1;
      return 0;
    });
  }

  /**
   * Perform garbage collection on old deltas
   */
  garbageCollect(): number {
    const cutoffTime = Date.now() - this.options.deltaTTL;
    const beforeCount = this.deltaBuffer.length;

    this.deltaBuffer = this.deltaBuffer.filter(
      entry => entry.timestamp > cutoffTime
    );

    return beforeCount - this.deltaBuffer.length;
  }

  /**
   * Start automatic garbage collection
   */
  startGarbageCollection(): void {
    if (this.gcTimer) {
      clearInterval(this.gcTimer);
    }

    this.gcTimer = setInterval(() => {
      this.garbageCollect();
    }, this.options.gcInterval);
  }

  /**
   * Stop automatic garbage collection
   */
  stopGarbageCollection(): void {
    if (this.gcTimer) {
      clearInterval(this.gcTimer);
      this.gcTimer = undefined;
    }
  }

  /**
   * Get buffer statistics
   */
  getStats(): {
    bufferSize: number;
    totalSize: number;
    oldestEntry: number | null;
    newestEntry: number | null;
    peerCount: number;
  } {
    const totalSize = this.deltaBuffer.reduce((sum, e) => sum + e.size, 0);

    return {
      bufferSize: this.deltaBuffer.length,
      totalSize,
      oldestEntry: this.deltaBuffer[0]?.timestamp ?? null,
      newestEntry: this.deltaBuffer[this.deltaBuffer.length - 1]?.timestamp ?? null,
      peerCount: this.lastSyncVectors.size
    };
  }

  /**
   * Clear the delta buffer
   */
  clearBuffer(): void {
    this.deltaBuffer = [];
  }

  /**
   * Reset sync state for a peer
   */
  resetPeerSync(peerId: string): void {
    this.lastSyncVectors.delete(peerId);
  }

  /**
   * Reset all sync state
   */
  resetAllSync(): void {
    this.lastSyncVectors.clear();
  }

  /**
   * Get last sync vector for a peer
   */
  getLastSyncVector(peerId: string): VectorClock | undefined {
    return this.lastSyncVectors.get(peerId);
  }
}

/**
 * CRDT Synchronizer - coordinates synchronization across multiple CRDTs
 */
export class CRDTSynchronizer {
  private crdts: Map<string, DeltaStateManager<unknown, unknown>>;
  private nodeId: string;

  constructor(nodeId: string) {
    this.nodeId = nodeId;
    this.crdts = new Map();
  }

  /**
   * Register a CRDT for synchronization
   */
  registerCRDT<T, D>(name: string, crdt: ICRDT<T, D>, options?: CRDTSyncOptions): DeltaStateManager<T, D> {
    const manager = new DeltaStateManager(crdt, options);
    this.crdts.set(name, manager as DeltaStateManager<unknown, unknown>);
    return manager;
  }

  /**
   * Unregister a CRDT
   */
  unregisterCRDT(name: string): void {
    const manager = this.crdts.get(name);
    if (manager) {
      manager.stopGarbageCollection();
      this.crdts.delete(name);
    }
  }

  /**
   * Get deltas for all registered CRDTs for a peer
   */
  getDeltasForPeer(peerId: string): Map<string, unknown[]> {
    const result = new Map<string, unknown[]>();

    for (const [name, manager] of this.crdts) {
      const deltas = manager.getDeltasForPeer(peerId);
      if (deltas.length > 0) {
        result.set(name, deltas);
      }
    }

    return result;
  }

  /**
   * Apply deltas to registered CRDTs
   */
  applyDeltas(deltas: Map<string, unknown[]>): void {
    for (const [name, deltaList] of deltas) {
      const manager = this.crdts.get(name);
      if (manager) {
        manager.applyDeltas(deltaList);
      }
    }
  }

  /**
   * Record successful sync with a peer
   */
  recordSync(peerId: string): void {
    for (const manager of this.crdts.values()) {
      manager.recordSync(peerId);
    }
  }

  /**
   * Get sync state for all CRDTs
   */
  getSyncState(): object {
    const state: { [name: string]: object } = {};

    for (const [name, manager] of this.crdts) {
      state[name] = manager.getStats();
    }

    return state;
  }

  /**
   * Perform garbage collection on all CRDTs
   */
  garbageCollect(): { [name: string]: number } {
    const results: { [name: string]: number } = {};

    for (const [name, manager] of this.crdts) {
      results[name] = manager.garbageCollect();
    }

    return results;
  }

  /**
   * Get the local node ID
   */
  getNodeId(): string {
    return this.nodeId;
  }
}

/**
 * Causal tracker for ensuring causal delivery of operations
 */
export class CausalTracker {
  private vectorClock: VectorClock;
  private nodeId: string;
  private causalBuffer: Map<string, { vectorClock: VectorClockData; operation: unknown }>;
  private deliveredEvents: Set<string>;

  constructor(nodeId: string) {
    this.nodeId = nodeId;
    this.vectorClock = new VectorClock(nodeId);
    this.causalBuffer = new Map();
    this.deliveredEvents = new Set();
  }

  /**
   * Track an event and check if it can be delivered
   */
  trackEvent(eventId: string, vectorClock: VectorClockData, operation: unknown): boolean {
    if (this.deliveredEvents.has(eventId)) {
      return false; // Already delivered
    }

    const eventClock = new VectorClock(this.nodeId, vectorClock);

    // Check if event can be delivered (all causal dependencies satisfied)
    if (this.canDeliver(eventClock)) {
      this.deliverEvent(eventId, eventClock, operation);
      this.processBufferedEvents();
      return true;
    } else {
      // Buffer for later delivery
      this.causalBuffer.set(eventId, { vectorClock, operation });
      return false;
    }
  }

  /**
   * Check if an event can be delivered
   */
  private canDeliver(eventClock: VectorClock): boolean {
    // Event can be delivered if it's after our current vector clock
    // or concurrent with it
    return !eventClock.isBefore(this.vectorClock);
  }

  /**
   * Deliver an event
   */
  private deliverEvent(eventId: string, eventClock: VectorClock, operation: unknown): void {
    // Update our vector clock
    this.vectorClock.merge(eventClock);
    this.deliveredEvents.add(eventId);
  }

  /**
   * Process buffered events that can now be delivered
   */
  private processBufferedEvents(): void {
    const deliverable: string[] = [];

    for (const [eventId, { vectorClock }] of this.causalBuffer) {
      const eventClock = new VectorClock(this.nodeId, vectorClock);
      if (this.canDeliver(eventClock)) {
        deliverable.push(eventId);
      }
    }

    // Deliver in order and remove from buffer
    for (const eventId of deliverable) {
      const event = this.causalBuffer.get(eventId)!;
      const eventClock = new VectorClock(this.nodeId, event.vectorClock);

      this.causalBuffer.delete(eventId);
      this.deliverEvent(eventId, eventClock, event.operation);
    }
  }

  /**
   * Get the current vector clock
   */
  getVectorClock(): VectorClock {
    return this.vectorClock.clone();
  }

  /**
   * Get buffered event count
   */
  getBufferedCount(): number {
    return this.causalBuffer.size;
  }

  /**
   * Clear the buffer
   */
  clearBuffer(): void {
    this.causalBuffer.clear();
  }
}
