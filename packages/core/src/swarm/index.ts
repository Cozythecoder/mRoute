/**
 * mRoute Swarm Module
 * Multi-agent orchestration with consensus, coordination, and intelligent routing
 * Based on ruflo architecture
 */

// =============================================================================
// Types
// =============================================================================

export * from './types.js';

// Re-export commonly used types for convenience
export type {
  SwarmId,
  AgentId,
  TaskId,
  AgentState,
  AgentType,
  AgentStatus,
  AgentCapabilities,
  AgentMetrics,
  TaskDefinition,
  TaskType,
  TaskStatus,
  TaskPriority,
  TopologyType,
  TopologyConfig,
  TopologyState,
  TopologyNode,
  ConsensusAlgorithm,
  ConsensusConfig,
  ConsensusProposal,
  ConsensusVote,
  ConsensusResult,
  Message,
  MessageType,
  MessageBusConfig,
  MessageBusStats,
  CoordinatorConfig,
  CoordinatorState,
  CoordinatorMetrics,
  SwarmStatus,
  SwarmEvent,
  SwarmEventType,
  PerformanceReport,
  AgentPoolConfig,
  AgentPoolState,
} from './types.js';

// =============================================================================
// Consensus Engines
// =============================================================================

export {
  ConsensusEngine,
  createConsensusEngine,
  selectOptimalAlgorithm,
  RaftConsensus,
  ByzantineConsensus,
  GossipConsensus,
} from './consensus/index.js';

export type {
  RaftConfig,
  RaftState,
  RaftNode,
  RaftLogEntry,
  ByzantineConfig,
  ByzantinePhase,
  ByzantineMessage,
  ByzantineNode,
  GossipConfig,
  GossipMessage,
  GossipNode,
} from './consensus/index.js';

// =============================================================================
// Queen Coordinator
// =============================================================================

export {
  QueenCoordinator,
  createQueenCoordinator,
} from './queen-coordinator.js';

export type {
  QueenCoordinatorConfig,
  TaskAnalysis,
  SubTask,
  MatchedPattern,
  ResourceRequirements,
  DelegationPlan,
  AgentAssignment,
  ParallelAssignment,
  ExecutionStrategy,
  AgentScore,
  HealthReport,
  DomainHealthStatus,
  AgentHealthEntry,
  Bottleneck,
  HealthAlert,
  HealthMetrics,
  Decision,
  DecisionType,
  ConsensusType,
  TaskResult,
  TaskMetrics,
  ISwarmCoordinator,
} from './queen-coordinator.js';

// =============================================================================
// SwarmAgentManager Integration
// =============================================================================

export {
  SwarmAgentManager,
  createSwarmAgentManager,
} from './integration.js';

export type {
  SwarmAgentManagerConfig,
  AgentResult,
} from './integration.js';

// =============================================================================
// Constants
// =============================================================================

export { SWARM_CONSTANTS } from './types.js';

/** Module version */
export const SWARM_VERSION = '1.0.0';

/** Performance targets for swarm operations */
export const PERFORMANCE_TARGETS = {
  /** Maximum latency for coordinating 15 agents */
  COORDINATION_LATENCY_MS: 100,
  /** Maximum latency for consensus operations */
  CONSENSUS_LATENCY_MS: 100,
  /** Minimum message throughput */
  MESSAGE_THROUGHPUT: 1000,
} as const;

/** Supported topology types */
export const TOPOLOGY_TYPES = ['mesh', 'hierarchical', 'centralized', 'hybrid'] as const;

/** Supported consensus algorithms */
export const CONSENSUS_ALGORITHMS = ['raft', 'byzantine', 'gossip', 'paxos'] as const;

/** Default swarm configuration */
export const DEFAULT_SWARM_CONFIG = {
  topology: {
    type: 'hierarchical' as const,
    maxAgents: 15,
  },
  consensus: {
    algorithm: 'raft' as const,
    threshold: 0.66,
    timeoutMs: 5000,
  },
  messageBus: {
    maxQueueSize: 10000,
    batchSize: 100,
  },
  agentPool: {
    minAgents: 1,
    maxAgents: 15,
    idleTimeoutMs: 300000,
  },
} as const;
