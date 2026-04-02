/**
 * Queen Coordinator - Weighted Consensus for Multi-Agent Swarm
 *
 * Implements 5 consensus types with Queen getting 3x voting weight:
 * - majority: Simple >50% approval
 * - supermajority: >66% approval required
 * - unanimous: 100% approval required
 * - weighted: Vote weight based on agent role (Queen = 3x)
 * - queen-override: Queen can override for emergency actions
 *
 * Decision types with configurable timeouts:
 * - task-assignment (majority: 5s)
 * - resource-allocation (supermajority: 10s)
 * - topology-change (supermajority: 10s)
 * - agent-termination (unanimous: 30s)
 * - priority-override (weighted: 10s)
 * - emergency-action (queen-override: 5s)
 *
 * @module packages/core/queen-coordinator
 */

import { EventEmitter } from "node:events";

// =============================================================================
// Core Types
// =============================================================================

/** Unique identifier for agents in the swarm */
export type AgentId = string;

/** Agent roles affecting voting weights */
export type AgentRole = "queen" | "worker" | "coordinator" | "specialist" | "observer";

/** Agent status in the swarm */
export type AgentStatus = "active" | "idle" | "busy" | "offline" | "suspended";

/** The 5 consensus types supported */
export type ConsensusType =
  | "majority"      // >50% approval
  | "supermajority" // >66% approval
  | "unanimous"     // 100% approval
  | "weighted"      // Vote weight based on role
  | "queen-override"; // Queen can unilaterally decide

/** The 6 decision types with default consensus requirements */
export type DecisionType =
  | "task-assignment"      // majority, 5s
  | "resource-allocation"  // supermajority, 10s
  | "topology-change"      // supermajority, 10s
  | "agent-termination"    // unanimous, 30s
  | "priority-override"    // weighted, 10s
  | "emergency-action";    // queen-override, 5s

/** Vote value */
export type VoteValue = "approve" | "reject" | "abstain";

/** Agent information for consensus participation */
export interface Agent {
  id: AgentId;
  role: AgentRole;
  status: AgentStatus;
  weight: number; // Base voting weight
  capabilities: string[];
  lastHeartbeat: Date;
  metadata?: Record<string, unknown>;
}

/** A vote in consensus */
export interface Vote {
  agentId: AgentId;
  value: VoteValue;
  timestamp: Date;
  reason?: string;
  confidence?: number; // 0-1 confidence in vote
}

/** Proposal for consensus decision */
export interface Proposal<T = unknown> {
  id: string;
  type: DecisionType;
  consensusType: ConsensusType;
  proposerId: AgentId;
  payload: T;
  description: string;
  createdAt: Date;
  deadline: Date;
  requiredQuorum?: number; // Minimum participation rate (0-1)
  metadata?: Record<string, unknown>;
}

/** Consensus result outcome */
export type ConsensusOutcome =
  | "approved"
  | "rejected"
  | "timed_out"
  | "quorum_not_met"
  | "queen_overridden";

/** Result of consensus process */
export interface ConsensusResult<T = unknown> {
  proposalId: string;
  outcome: ConsensusOutcome;
  approved: boolean;
  finalDecision: T | null;
  votes: Map<AgentId, Vote>;
  tallies: VoteTallies;
  participatingAgents: AgentId[];
  absentAgents: AgentId[];
  durationMs: number;
  queenOverride?: {
    applied: boolean;
    reason?: string;
  };
  metadata?: Record<string, unknown>;
}

/** Vote tallies by category */
export interface VoteTallies {
  totalAgents: number;
  totalVotes: number;
  approvals: number;
  rejections: number;
  abstentions: number;
  approvalRate: number; // 0-1
  weightedApprovals: number;
  weightedTotal: number;
  weightedApprovalRate: number; // 0-1
}

/** Default timeouts by consensus type (in milliseconds) */
export interface ConsensusTimeouts {
  majority: number;
  supermajority: number;
  unanimous: number;
  weighted: number;
  "queen-override": number;
}

/** Queen Coordinator configuration */
export interface QueenCoordinatorConfig {
  /** Default timeouts for each consensus type */
  timeouts: ConsensusTimeouts;
  /** Queen's voting weight multiplier (default: 3) */
  queenWeightMultiplier: number;
  /** Voting weights by agent role */
  roleWeights: Record<AgentRole, number>;
  /** Whether Queen can override in weighted consensus */
  enableQueenOverride: boolean;
  /** Minimum quorum required (0-1, default: 0.5) */
  minQuorum: number;
  /** Heartbeat timeout for agent health (ms) */
  heartbeatTimeoutMs: number;
  /** Whether to emit detailed events */
  verboseEvents: boolean;
}

/** Active consensus session */
interface ConsensusSession<T = unknown> {
  proposal: Proposal<T>;
  votes: Map<AgentId, Vote>;
  startTime: number;
  timeoutId: NodeJS.Timeout;
  resolve: (result: ConsensusResult<T>) => void;
  reject: (error: Error) => void;
}

/** Decision record for history */
export interface DecisionRecord<T = unknown> {
  id: string;
  timestamp: Date;
  proposal: Proposal<T>;
  result: ConsensusResult<T>;
  executed: boolean;
  executionTime?: Date;
}

// =============================================================================
// Events
// =============================================================================

/** Queen Coordinator event types */
export interface QueenCoordinatorEvents {
  "agent:registered": { agent: Agent };
  "agent:unregistered": { agentId: AgentId };
  "agent:status:changed": { agentId: AgentId; previous: AgentStatus; current: AgentStatus };
  "consensus:started": { proposalId: string; proposal: Proposal };
  "consensus:vote": { proposalId: string; vote: Vote };
  "consensus:completed": { proposalId: string; result: ConsensusResult };
  "consensus:timeout": { proposalId: string; elapsedMs: number };
  "consensus:queen-override": { proposalId: string; reason: string };
  "decision:executed": { record: DecisionRecord };
  "error": { error: Error; context?: string };
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: QueenCoordinatorConfig = {
  timeouts: {
    majority: 5000,        // 5 seconds
    supermajority: 10000,  // 10 seconds
    unanimous: 30000,      // 30 seconds
    weighted: 10000,       // 10 seconds
    "queen-override": 5000, // 5 seconds
  },
  queenWeightMultiplier: 3,
  roleWeights: {
    queen: 3,
    coordinator: 2,
    specialist: 1.5,
    worker: 1,
    observer: 0.5,
  },
  enableQueenOverride: true,
  minQuorum: 0.5,
  heartbeatTimeoutMs: 30000,
  verboseEvents: false,
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Generate unique ID
 */
function generateId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Get default consensus type for decision type
 */
function getDefaultConsensusType(decisionType: DecisionType): ConsensusType {
  const map: Record<DecisionType, ConsensusType> = {
    "task-assignment": "majority",
    "resource-allocation": "supermajority",
    "topology-change": "supermajority",
    "agent-termination": "unanimous",
    "priority-override": "weighted",
    "emergency-action": "queen-override",
  };
  return map[decisionType];
}

/**
 * Get default timeout for consensus type
 */
function getDefaultTimeout(consensusType: ConsensusType, timeouts: ConsensusTimeouts): number {
  return timeouts[consensusType];
}

// =============================================================================
// Queen Coordinator Class
// =============================================================================

/**
 * Queen Coordinator - Central orchestrator with weighted consensus
 *
 * Features:
 * - 5 consensus types: majority, supermajority, unanimous, weighted, queen-override
 * - Queen gets 3x voting weight in weighted consensus
 * - Queen override for emergency actions
 * - Configurable timeouts per decision type
 * - Agent registration and health monitoring
 * - Full event emitters for integration
 */
export class QueenCoordinator extends EventEmitter {
  private config: QueenCoordinatorConfig;
  private agents: Map<AgentId, Agent> = new Map();
  private activeSessions: Map<string, ConsensusSession<any>> = new Map();
  private decisionHistory: DecisionRecord[] = [];
  private queenId: AgentId | undefined;
  private isRunning = false;

  /**
   * Create a new Queen Coordinator
   * @param config - Partial configuration to override defaults
   */
  constructor(config: Partial<QueenCoordinatorConfig> = {}) {
    super();
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  /**
   * Initialize the coordinator
   */
  async initialize(): Promise<void> {
    this.isRunning = true;
    this.emit("initialized", { config: this.config });
  }

  /**
   * Shutdown the coordinator
   * @param force - Whether to force close active sessions
   */
  async shutdown(force = false): Promise<void> {
    this.isRunning = false;

    // Close all active sessions
    if (force) {
      const sessions = Array.from(this.activeSessions.entries());
      for (const [id, session] of sessions) {
        clearTimeout(session.timeoutId);
        session.resolve(this.createTimeoutResult(session.proposal));
        this.activeSessions.delete(id);
      }
    }

    this.emit("shutdown", {
      activeSessions: this.activeSessions.size,
      totalAgents: this.agents.size,
      totalDecisions: this.decisionHistory.length,
    });
  }

  // ===========================================================================
  // Agent Management
  // ===========================================================================

  /**
   * Register a new agent with the coordinator
   * @param agent - Agent to register
   */
  registerAgent(agent: Omit<Agent, "weight">): void {
    const fullAgent: Agent = {
      ...agent,
      weight: this.calculateWeight(agent.role),
    };

    this.agents.set(agent.id, fullAgent);

    // Track Queen
    if (agent.role === "queen") {
      this.queenId = agent.id;
    }

    this.emit("agent:registered", { agent: fullAgent });
  }

  /**
   * Unregister an agent
   * @param agentId - ID of agent to remove
   */
  unregisterAgent(agentId: AgentId): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    this.agents.delete(agentId);

    if (agent.role === "queen" && this.queenId === agentId) {
      this.queenId = undefined;
    }

    this.emit("agent:unregistered", { agentId });
  }

  /**
   * Update agent status
   * @param agentId - Agent ID
   * @param status - New status
   */
  updateAgentStatus(agentId: AgentId, status: AgentStatus): void {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent ${agentId} not found`);
    }

    const previous = agent.status;
    agent.status = status;
    agent.lastHeartbeat = new Date();

    this.emit("agent:status:changed", { agentId, previous, current: status });
  }

  /**
   * Get agent by ID
   */
  getAgent(agentId: AgentId): Agent | undefined {
    return this.agents.get(agentId);
  }

  /**
   * Get all registered agents
   */
  getAllAgents(): Agent[] {
    return Array.from(this.agents.values());
  }

  /**
   * Get active (non-offline) agents
   */
  getActiveAgents(): Agent[] {
    return this.getAllAgents().filter(
      (a) => a.status !== "offline" && a.status !== "suspended"
    );
  }

  /**
   * Get the Queen agent
   */
  getQueen(): Agent | undefined {
    return this.queenId ? this.agents.get(this.queenId) : undefined;
  }

  /**
   * Check if an agent is the Queen
   */
  isQueen(agentId: AgentId): boolean {
    return agentId === this.queenId;
  }

  // ===========================================================================
  // Consensus Methods
  // ===========================================================================

  /**
   * Start a consensus process for a proposal
   * @param proposal - The proposal to vote on
   * @returns Promise resolving to consensus result
   */
  async propose<T>(proposal: Omit<Proposal<T>, "id" | "createdAt" | "deadline">): Promise<ConsensusResult<T>> {
    if (!this.isRunning) {
      throw new Error("Coordinator not initialized");
    }

    const fullProposal: Proposal<T> = {
      ...proposal,
      id: generateId(),
      createdAt: new Date(),
      deadline: new Date(
        Date.now() + (proposal.consensusType === "queen-override"
          ? this.config.timeouts["queen-override"]
          : getDefaultTimeout(proposal.consensusType, this.config.timeouts))
      ),
    };

    return new Promise((resolve, reject) => {
      const timeoutMs = fullProposal.deadline.getTime() - Date.now();

      const timeoutId = setTimeout(() => {
        this.handleTimeout(fullProposal.id);
      }, timeoutMs);

      const session: ConsensusSession<T> = {
        proposal: fullProposal,
        votes: new Map(),
        startTime: performance.now(),
        timeoutId,
        resolve,
        reject,
      };

      this.activeSessions.set(fullProposal.id, session);

      this.emit("consensus:started", {
        proposalId: fullProposal.id,
        proposal: fullProposal,
      });

      // For queen-override, auto-approve if Queen exists
      if (proposal.consensusType === "queen-override" && this.queenId) {
        this.queenOverride(fullProposal.id, "Emergency action - Queen override applied");
      }
    });
  }

  /**
   * Submit a vote for an active proposal
   * @param proposalId - Proposal ID
   * @param vote - Vote details
   */
  submitVote(proposalId: string, vote: Omit<Vote, "timestamp">): void {
    const session = this.activeSessions.get(proposalId);
    if (!session) {
      throw new Error(`Proposal ${proposalId} not found or already completed`);
    }

    const fullVote: Vote = {
      ...vote,
      timestamp: new Date(),
    };

    session.votes.set(vote.agentId, fullVote);

    this.emit("consensus:vote", { proposalId, vote: fullVote });

    // Check if consensus is reached
    this.checkConsensus(proposalId);
  }

  /**
   * Queen override - immediately resolve proposal with Queen's decision
   * @param proposalId - Proposal to override
   * @param reason - Reason for override
   */
  queenOverride(proposalId: string, reason: string): void {
    if (!this.config.enableQueenOverride) {
      throw new Error("Queen override is disabled");
    }

    const session = this.activeSessions.get(proposalId);
    if (!session) {
      throw new Error(`Proposal ${proposalId} not found`);
    }

    clearTimeout(session.timeoutId);

    const result = this.createQueenOverrideResult(session, reason);
    this.finalizeConsensus(proposalId, result);

    this.emit("consensus:queen-override", { proposalId, reason });
  }

  /**
   * Get active proposal by ID
   */
  getActiveProposal(proposalId: string): Proposal | undefined {
    return this.activeSessions.get(proposalId)?.proposal;
  }

  /**
   * Get all active proposals
   */
  getActiveProposals(): Proposal[] {
    return Array.from(this.activeSessions.values()).map((s) => s.proposal);
  }

  // ===========================================================================
  // Quick Consensus Helpers
  // ===========================================================================

  /**
   * Quick majority vote
   * @param decisionType - Type of decision
   * @param payload - Proposal payload
   * @param description - Human-readable description
   */
  async majority<T>(
    decisionType: DecisionType,
    payload: T,
    description: string,
    proposerId: AgentId
  ): Promise<ConsensusResult<T>> {
    return this.propose({
      type: decisionType,
      consensusType: "majority",
      proposerId,
      payload,
      description,
    });
  }

  /**
   * Quick supermajority vote (66% required)
   */
  async supermajority<T>(
    decisionType: DecisionType,
    payload: T,
    description: string,
    proposerId: AgentId
  ): Promise<ConsensusResult<T>> {
    return this.propose({
      type: decisionType,
      consensusType: "supermajority",
      proposerId,
      payload,
      description,
    });
  }

  /**
   * Quick unanimous vote (100% required)
   */
  async unanimous<T>(
    decisionType: DecisionType,
    payload: T,
    description: string,
    proposerId: AgentId
  ): Promise<ConsensusResult<T>> {
    return this.propose({
      type: decisionType,
      consensusType: "unanimous",
      proposerId,
      payload,
      description,
    });
  }

  /**
   * Quick weighted vote (Queen = 3x)
   */
  async weighted<T>(
    decisionType: DecisionType,
    payload: T,
    description: string,
    proposerId: AgentId
  ): Promise<ConsensusResult<T>> {
    return this.propose({
      type: decisionType,
      consensusType: "weighted",
      proposerId,
      payload,
      description,
    });
  }

  /**
   * Quick Queen override (emergency action)
   */
  async queenOverrideProposal<T>(
    decisionType: DecisionType,
    payload: T,
    description: string,
    proposerId: AgentId,
    overrideReason: string
  ): Promise<ConsensusResult<T>> {
    const result = await this.propose({
      type: decisionType,
      consensusType: "queen-override",
      proposerId,
      payload,
      description,
    });

    // If Queen is proposer, auto-apply override
    if (this.isQueen(proposerId)) {
      this.queenOverride(result.proposalId, overrideReason);
    }

    return result;
  }

  // ===========================================================================
  // Decision History
  // ===========================================================================

  /**
   * Get decision history
   * @param limit - Maximum records to return
   * @param type - Filter by decision type
   */
  getDecisionHistory(limit?: number, type?: DecisionType): DecisionRecord[] {
    let records = this.decisionHistory;

    if (type) {
      records = records.filter((r) => r.proposal.type === type);
    }

    if (limit) {
      records = records.slice(-limit);
    }

    return records;
  }

  /**
   * Mark a decision as executed
   */
  markDecisionExecuted(decisionId: string): void {
    const record = this.decisionHistory.find((r) => r.id === decisionId);
    if (record) {
      record.executed = true;
      record.executionTime = new Date();
      this.emit("decision:executed", { record });
    }
  }

  // ===========================================================================
  // Configuration
  // ===========================================================================

  /**
   * Update configuration
   */
  updateConfig(config: Partial<QueenCoordinatorConfig>): void {
    this.config = { ...this.config, ...config };

    // Recalculate agent weights
    const agents = Array.from(this.agents.values());
    for (const agent of agents) {
      agent.weight = this.calculateWeight(agent.role);
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): QueenCoordinatorConfig {
    return { ...this.config };
  }

  // ===========================================================================
  // Private Methods
  // ===========================================================================

  /**
   * Calculate voting weight for an agent role
   */
  private calculateWeight(role: AgentRole): number {
    const baseWeight = this.config.roleWeights[role] || 1;
    return role === "queen" ? baseWeight * this.config.queenWeightMultiplier : baseWeight;
  }

  /**
   * Check if consensus has been reached
   */
  private checkConsensus(proposalId: string): void {
    const session = this.activeSessions.get(proposalId);
    if (!session) return;

    const { proposal, votes } = session;
    const activeAgents = this.getActiveAgents();
    const tallies = this.calculateTallies(votes, activeAgents);

    // Check quorum
    const quorumRate = tallies.totalVotes / tallies.totalAgents;
    if (proposal.requiredQuorum && quorumRate < proposal.requiredQuorum) {
      return; // Wait for more votes
    }

    // Determine if consensus is reached based on type
    let approved = false;
    let complete = false;

    switch (proposal.consensusType) {
      case "majority":
        approved = tallies.approvals > tallies.totalAgents / 2;
        complete = tallies.totalVotes >= Math.ceil(tallies.totalAgents * this.config.minQuorum);
        break;

      case "supermajority":
        approved = tallies.approvals > tallies.totalAgents * 0.66;
        complete = tallies.totalVotes >= Math.ceil(tallies.totalAgents * this.config.minQuorum);
        break;

      case "unanimous":
        approved = tallies.approvals === tallies.totalAgents && tallies.rejections === 0;
        complete = tallies.totalVotes === tallies.totalAgents;
        break;

      case "weighted":
        approved = tallies.weightedApprovalRate > 0.5;
        complete = tallies.totalVotes >= Math.ceil(tallies.totalAgents * this.config.minQuorum);
        break;

      case "queen-override":
        // Handled separately via queenOverride method
        return;
    }

    if (approved || (complete && !approved)) {
      clearTimeout(session.timeoutId);
      const result = this.createResult(session, approved, tallies);
      this.finalizeConsensus(proposalId, result);
    }
  }

  /**
   * Handle consensus timeout
   */
  private handleTimeout(proposalId: string): void {
    const session = this.activeSessions.get(proposalId);
    if (!session) return;

    const result = this.createTimeoutResult(session.proposal);
    this.finalizeConsensus(proposalId, result);

    this.emit("consensus:timeout", {
      proposalId,
      elapsedMs: performance.now() - session.startTime,
    });
  }

  /**
   * Finalize consensus and clean up
   */
  private finalizeConsensus<T>(proposalId: string, result: ConsensusResult<T>): void {
    const session = this.activeSessions.get(proposalId);
    if (!session) return;

    this.activeSessions.delete(proposalId);

    // Record in history
    const record: DecisionRecord<T> = {
      id: generateId(),
      timestamp: new Date(),
      proposal: session.proposal as Proposal<T>,
      result,
      executed: false,
    };
    this.decisionHistory.push(record);

    // Resolve the promise
    session.resolve(result);

    this.emit("consensus:completed", { proposalId, result });
  }

  /**
   * Calculate vote tallies
   */
  private calculateTallies(votes: Map<AgentId, Vote>, activeAgents: Agent[]): VoteTallies {
    let approvals = 0;
    let rejections = 0;
    let abstentions = 0;
    let weightedApprovals = 0;
    let weightedTotal = 0;

    for (const agent of activeAgents) {
      const vote = votes.get(agent.id);
      const weight = agent.weight;

      weightedTotal += weight;

      if (vote) {
        switch (vote.value) {
          case "approve":
            approvals++;
            weightedApprovals += weight;
            break;
          case "reject":
            rejections++;
            break;
          case "abstain":
            abstentions++;
            // Abstentions don't count toward weighted approval
            weightedTotal -= weight;
            break;
        }
      }
    }

    return {
      totalAgents: activeAgents.length,
      totalVotes: votes.size,
      approvals,
      rejections,
      abstentions,
      approvalRate: activeAgents.length > 0 ? approvals / activeAgents.length : 0,
      weightedApprovals,
      weightedTotal,
      weightedApprovalRate: weightedTotal > 0 ? weightedApprovals / weightedTotal : 0,
    };
  }

  /**
   * Create consensus result
   */
  private createResult<T>(
    session: ConsensusSession<T>,
    approved: boolean,
    tallies: VoteTallies
  ): ConsensusResult<T> {
    const activeAgents = this.getActiveAgents();
    const participatingAgents: AgentId[] = [];
    const absentAgents: AgentId[] = [];

    for (const agent of activeAgents) {
      if (session.votes.has(agent.id)) {
        participatingAgents.push(agent.id);
      } else {
        absentAgents.push(agent.id);
      }
    }

    return {
      proposalId: session.proposal.id,
      outcome: approved ? "approved" : "rejected",
      approved,
      finalDecision: approved ? session.proposal.payload : null,
      votes: session.votes,
      tallies,
      participatingAgents,
      absentAgents,
      durationMs: performance.now() - session.startTime,
      queenOverride: {
        applied: false,
      },
    };
  }

  /**
   * Create timeout result
   */
  private createTimeoutResult<T>(proposal: Proposal<T>): ConsensusResult<T> {
    return {
      proposalId: proposal.id,
      outcome: "timed_out",
      approved: false,
      finalDecision: null,
      votes: new Map(),
      tallies: {
        totalAgents: this.getActiveAgents().length,
        totalVotes: 0,
        approvals: 0,
        rejections: 0,
        abstentions: 0,
        approvalRate: 0,
        weightedApprovals: 0,
        weightedTotal: 0,
        weightedApprovalRate: 0,
      },
      participatingAgents: [],
      absentAgents: this.getActiveAgents().map((a) => a.id),
      durationMs: 0,
      queenOverride: {
        applied: false,
      },
    };
  }

  /**
   * Create Queen override result
   */
  private createQueenOverrideResult<T>(
    session: ConsensusSession<T>,
    reason: string
  ): ConsensusResult<T> {
    const tallies = this.calculateTallies(session.votes, this.getActiveAgents());

    return {
      proposalId: session.proposal.id,
      outcome: "queen_overridden",
      approved: true,
      finalDecision: session.proposal.payload,
      votes: session.votes,
      tallies,
      participatingAgents: Array.from(session.votes.keys()),
      absentAgents: this.getActiveAgents()
        .filter((a) => !session.votes.has(a.id))
        .map((a) => a.id),
      durationMs: performance.now() - session.startTime,
      queenOverride: {
        applied: true,
        reason,
      },
    };
  }

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  /**
   * Get coordinator statistics
   */
  getStats(): {
    totalAgents: number;
    activeAgents: number;
    activeProposals: number;
    totalDecisions: number;
    queenPresent: boolean;
  } {
    return {
      totalAgents: this.agents.size,
      activeAgents: this.getActiveAgents().length,
      activeProposals: this.activeSessions.size,
      totalDecisions: this.decisionHistory.length,
      queenPresent: !!this.queenId,
    };
  }

  /**
   * Get voting power distribution
   */
  getVotingPower(): Map<AgentId, { role: AgentRole; weight: number; percentage: number }> {
    const activeAgents = this.getActiveAgents();
    const totalWeight = activeAgents.reduce((sum, a) => sum + a.weight, 0);

    const distribution = new Map();
    for (const agent of activeAgents) {
      distribution.set(agent.id, {
        role: agent.role,
        weight: agent.weight,
        percentage: totalWeight > 0 ? (agent.weight / totalWeight) * 100 : 0,
      });
    }

    return distribution;
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create a Queen Coordinator with default configuration
 */
export function createQueenCoordinator(
  config?: Partial<QueenCoordinatorConfig>
): QueenCoordinator {
  return new QueenCoordinator(config);
}

// =============================================================================
// Type Guards
// =============================================================================

/**
 * Check if value is a valid ConsensusType
 */
export function isConsensusType(value: unknown): value is ConsensusType {
  return (
    typeof value === "string" &&
    ["majority", "supermajority", "unanimous", "weighted", "queen-override"].includes(value)
  );
}

/**
 * Check if value is a valid DecisionType
 */
export function isDecisionType(value: unknown): value is DecisionType {
  return (
    typeof value === "string" &&
    [
      "task-assignment",
      "resource-allocation",
      "topology-change",
      "agent-termination",
      "priority-override",
      "emergency-action",
    ].includes(value)
  );
}

/**
 * Check if value is a valid AgentRole
 */
export function isAgentRole(value: unknown): value is AgentRole {
  return (
    typeof value === "string" &&
    ["queen", "worker", "coordinator", "specialist", "observer"].includes(value)
  );
}
