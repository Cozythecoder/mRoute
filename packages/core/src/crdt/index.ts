/**
 * CRDT (Conflict-free Replicated Data Types) Module
 *
 * Provides implementations of various CRDT types for eventually consistent
 * distributed state management:
 *
 * - G-Counter: Grow-only Counter
 * - PN-Counter: Positive-Negative Counter (supports decrement)
 * - OR-Set: Observed-Remove Set with tombstones
 * - LWW-Register: Last-Write-Wins Register
 * - MV-Register: Multi-Value Register (keeps concurrent values)
 * - OR-Map: Observed-Remove Map with CRDT values
 * - RGA: Replicated Growable Array (sequence CRDT)
 * - Delta-State: Efficient delta-based synchronization
 * - VectorClock: Causal ordering and conflict detection
 *
 * @example
 * ```typescript
 * import { GCounter, VectorClock } from "@mroute/core/crdt";
 *
 * const counter = new GCounter("node-1", ["node-1", "node-2"]);
 * counter.increment(5);
 *
 * // On another node
 * const counter2 = new GCounter("node-2", ["node-1", "node-2"]);
 * counter2.merge(counter);
 * console.log(counter2.value()); // 5
 * ```
 */

// Vector Clocks and Causal Ordering
export {
  VectorClock,
  HybridLogicalClock,
  type VectorClockData
} from "./vector-clock.js";

// Base Types and Classes
export {
  BaseCRDT,
  compareCRDTs,
  type ICRDT,
  type CRDTDelta,
  type CRDTUpdateEvent,
  type CRDTComparisonResult,
  type CRDTSerialized,
  type CRDTSyncOptions
} from "./types.js";

// G-Counter (Grow-only Counter)
export {
  GCounter,
  type GCounterDelta,
  type GCounterSerialized
} from "./g-counter.js";

// PN-Counter (Positive-Negative Counter)
export {
  PNCounter,
  type PNCounterDelta,
  type PNCounterSerialized
} from "./pn-counter.js";

// OR-Set (Observed-Remove Set)
export {
  ORSet,
  type TagInfo,
  type ORSetDelta,
  type ORSetSerialized
} from "./or-set.js";

// LWW-Register (Last-Write-Wins Register)
export {
  LWWRegister,
  MVRegister,
  type LWWRegisterDelta,
  type LWWRegisterSerialized,
  type MVRegisterEntry
} from "./lww-register.js";

// OR-Map (Observed-Remove Map)
export {
  ORMap,
  createORMap,
  type ORMapEntry,
  type ORMapDelta,
  type ORMapSerialized
} from "./or-map.js";

// RGA (Replicated Growable Array)
export {
  RGA,
  type RGAID,
  type RGAVertex,
  type RGADelta,
  type RGASerialized
} from "./rga.js";

// Delta-State Synchronization
export {
  DeltaStateManager,
  CRDTSynchronizer,
  CausalTracker,
  type BufferedDelta
} from "./delta-state.js";

// Factory function for creating CRDT instances
export function createCRDT<T extends string>(
  type: T,
  nodeId: string,
  ...args: unknown[]
): T extends "G_COUNTER" ? import("./g-counter.js").GCounter :
   T extends "PN_COUNTER" ? import("./pn-counter.js").PNCounter :
   T extends "OR_SET" ? import("./or-set.js").ORSet :
   T extends "LWW_REGISTER" ? import("./lww-register.js").LWWRegister :
   T extends "MV_REGISTER" ? import("./lww-register.js").MVRegister :
   T extends "OR_MAP" ? import("./or-map.js").ORMap<any, any> :
   T extends "RGA" ? import("./rga.js").RGA :
   never {
  switch (type) {
    case "G_COUNTER":
      return new (require("./g-counter.js").GCounter)(nodeId, ...args) as any;
    case "PN_COUNTER":
      return new (require("./pn-counter.js").PNCounter)(nodeId, ...args) as any;
    case "OR_SET":
      return new (require("./or-set.js").ORSet)(nodeId, ...args) as any;
    case "LWW_REGISTER":
      return new (require("./lww-register.js").LWWRegister)(nodeId, ...args) as any;
    case "MV_REGISTER":
      return new (require("./lww-register.js").MVRegister)(nodeId, ...args) as any;
    case "OR_MAP":
      return new (require("./or-map.js").ORMap)(nodeId, ...args) as any;
    case "RGA":
      return new (require("./rga.js").RGA)(nodeId, ...args) as any;
    default:
      throw new Error(`Unknown CRDT type: ${type}`);
  }
}
