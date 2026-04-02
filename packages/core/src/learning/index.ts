/**
 * SONA Learning Module
 *
 * Self-Optimizing Neural Architecture for agent learning and adaptation.
 *
 * Features:
 * - <0.05ms real-time adaptation via LoRA
 * - EWC++ for catastrophic forgetting prevention
 * - 9 integrated RL algorithms
 * - Agent interaction learning
 * - Pattern recognition and retrieval
 *
 * @module @mRoute/core/learning
 */

export {
  // Main class
  SonaLearning,
  createSonaLearning,
  DEFAULT_SONA_CONFIG,

  // Components
  EWCPlus,
  LoRAEngine,

  // Types
  type SONAConfig,
  type LearningPattern,
  type AdaptationResult,
  type TrajectoryStep,
  type AgentTrajectory,
  type RLAlgorithm,
  type LoRAAdapter,
  type EWCState,
  type SONAStats,
  type PatternMatch,
} from './sona.js';
