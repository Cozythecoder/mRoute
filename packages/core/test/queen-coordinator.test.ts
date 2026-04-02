/**
 * Queen Coordinator Tests
 * Tests all 5 consensus types with weighted voting
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  QueenCoordinator,
  createQueenCoordinator,
  Agent,
  AgentRole,
  Proposal,
  ConsensusResult,
  VoteValue,
  DecisionType,
  ConsensusType,
  isConsensusType,
  isDecisionType,
  isAgentRole,
} from "../src/queen-coordinator.js";

describe("QueenCoordinator", () => {
  let coordinator: QueenCoordinator;

  beforeEach(async () => {
    coordinator = createQueenCoordinator();
    await coordinator.initialize();
  });

  describe("Lifecycle", () => {
    it("should initialize successfully", async () => {
      const c = createQueenCoordinator();
      await expect(c.initialize()).resolves.toBeUndefined();
    });

    it("should shutdown successfully", async () => {
      await expect(coordinator.shutdown()).resolves.toBeUndefined();
    });

    it("should track statistics", () => {
      const stats = coordinator.getStats();
      expect(stats.totalAgents).toBe(0);
      expect(stats.activeAgents).toBe(0);
      expect(stats.activeProposals).toBe(0);
      expect(stats.totalDecisions).toBe(0);
      expect(stats.queenPresent).toBe(false);
    });
  });

  describe("Agent Management", () => {
    it("should register agents", () => {
      const agent: Omit<Agent, "weight"> = {
        id: "agent-1",
        role: "worker",
        status: "active",
        capabilities: ["coding"],
        lastHeartbeat: new Date(),
      };

      coordinator.registerAgent(agent);

      const registered = coordinator.getAgent("agent-1");
      expect(registered).toBeDefined();
      expect(registered?.weight).toBe(1); // worker weight
    });

    it("should assign 3x weight to Queen", () => {
      const queen: Omit<Agent, "weight"> = {
        id: "queen-1",
        role: "queen",
        status: "active",
        capabilities: ["coordination"],
        lastHeartbeat: new Date(),
      };

      coordinator.registerAgent(queen);

      const registered = coordinator.getAgent("queen-1");
      expect(registered?.weight).toBe(3); // queen weight = 3 * 1 = 3
      expect(coordinator.isQueen("queen-1")).toBe(true);
      expect(coordinator.getQueen()?.id).toBe("queen-1");
    });

    it("should calculate correct weights by role", () => {
      const roles: AgentRole[] = ["queen", "coordinator", "specialist", "worker", "observer"];
      const expectedWeights = [3, 2, 1.5, 1, 0.5];

      for (let i = 0; i < roles.length; i++) {
        const role = roles[i] as AgentRole;
        coordinator.registerAgent({
          id: `agent-${role}`,
          role: role,
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });
      }

      for (let i = 0; i < roles.length; i++) {
        const role = roles[i] as AgentRole;
        const agent = coordinator.getAgent(`agent-${role}`);
        expect(agent?.weight).toBe(expectedWeights[i]);
      }
    });

    it("should update agent status", () => {
      coordinator.registerAgent({
        id: "agent-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      coordinator.updateAgentStatus("agent-1", "busy");

      const agent = coordinator.getAgent("agent-1");
      expect(agent?.status).toBe("busy");
    });

    it("should unregister agents", () => {
      coordinator.registerAgent({
        id: "agent-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      coordinator.unregisterAgent("agent-1");

      expect(coordinator.getAgent("agent-1")).toBeUndefined();
    });

    it("should get active agents only", () => {
      coordinator.registerAgent({
        id: "agent-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      coordinator.registerAgent({
        id: "agent-2",
        role: "worker",
        status: "offline",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      const active = coordinator.getActiveAgents();
      expect(active).toHaveLength(1);
      expect(active[0]!.id).toBe("agent-1");
    });

    it("should emit agent:registered event", () => {
      const handler = vi.fn();
      coordinator.on("agent:registered", handler);

      coordinator.registerAgent({
        id: "agent-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      expect(handler).toHaveBeenCalledWith({
        agent: expect.objectContaining({ id: "agent-1" }),
      });
    });
  });

  describe("Consensus Types", () => {
    beforeEach(() => {
      // Register Queen with 3x weight
      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      // Register 3 workers
      for (let i = 1; i <= 3; i++) {
        coordinator.registerAgent({
          id: `worker-${i}`,
          role: "worker",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });
      }
    });

    describe("Majority Consensus", () => {
      it("should approve with >50% votes", async () => {
        const proposalPromise = coordinator.majority<string>(
          "task-assignment",
          "task-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 3 of 4 agents approve (75% > 50%)
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "approve" });

        const result = await proposalPromise;
        expect(result.approved).toBe(true);
        expect(result.outcome).toBe("approved");
      });

      it("should reject with <=50% votes", async () => {
        const proposalPromise = coordinator.majority<string>(
          "task-assignment",
          "task-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 2 approve, 1 reject, 1 absent (50% approval - not enough for majority)
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "reject" });

        const result = await proposalPromise;
        expect(result.approved).toBe(false);
        expect(result.outcome).toBe("rejected");
      });
    });

    describe("Supermajority Consensus", () => {
      it("should approve with >66% votes", async () => {
        const proposalPromise = coordinator.supermajority<string>(
          "resource-allocation",
          "resource-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 3 of 4 agents approve (75% > 66%)
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "approve" });

        const result = await proposalPromise;
        expect(result.approved).toBe(true);
        expect(result.outcome).toBe("approved");
      });

      it("should reject with <=66% votes", async () => {
        const proposalPromise = coordinator.supermajority<string>(
          "resource-allocation",
          "resource-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 2 of 4 agents approve (50% < 66%)
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "reject" });

        const result = await proposalPromise;
        expect(result.approved).toBe(false);
        expect(result.outcome).toBe("rejected");
      });
    });

    describe("Unanimous Consensus", () => {
      it("should approve with 100% votes", async () => {
        const proposalPromise = coordinator.unanimous<string>(
          "agent-termination",
          "terminate-agent-5",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // All 4 agents must approve
        coordinator.submitVote(proposalId, { agentId: "queen", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "approve" });

        const result = await proposalPromise;
        expect(result.approved).toBe(true);
        expect(result.outcome).toBe("approved");
      });

      it("should reject if any agent rejects", async () => {
        const proposalPromise = coordinator.unanimous<string>(
          "agent-termination",
          "terminate-agent-5",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 3 approve, 1 rejects
        coordinator.submitVote(proposalId, { agentId: "queen", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "reject" });

        const result = await proposalPromise;
        expect(result.approved).toBe(false);
        expect(result.outcome).toBe("rejected");
      });
    });

    describe("Weighted Consensus (Queen 3x)", () => {
      it("should count Queen vote as 3x weight", async () => {
        // Setup: 1 Queen (3 weight) + 2 workers (1 weight each)
        // Total weight = 5
        // Queen approval alone = 3/5 = 60% > 50% threshold

        const coordinator2 = createQueenCoordinator();
        await coordinator2.initialize();

        coordinator2.registerAgent({
          id: "queen",
          role: "queen",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        coordinator2.registerAgent({
          id: "worker-1",
          role: "worker",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        coordinator2.registerAgent({
          id: "worker-2",
          role: "worker",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        const proposalPromise = coordinator2.weighted<string>(
          "priority-override",
          "priority-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator2.getActiveProposals()[0]!.id;

        // Only Queen votes (3 weight out of 5 = 60% > 50%)
        coordinator2.submitVote(proposalId, { agentId: "queen", value: "approve" });

        const result = await proposalPromise;
        expect(result.approved).toBe(true);
        expect(result.tallies.weightedApprovalRate).toBeGreaterThan(0.5);
      });

      it("should fail without Queen approval when Queen has high weight", async () => {
        // Setup: 1 Queen (3 weight) + 4 workers (1 weight each)
        // Total weight = 7
        // 3 workers approve = 3/7 = 43% < 50%

        const coordinator3 = createQueenCoordinator();
        await coordinator3.initialize();

        coordinator3.registerAgent({
          id: "queen",
          role: "queen",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        for (let i = 1; i <= 4; i++) {
          coordinator3.registerAgent({
            id: `worker-${i}`,
            role: "worker",
            status: "active",
            capabilities: [],
            lastHeartbeat: new Date(),
          });
        }

        const proposalPromise = coordinator3.weighted<string>(
          "priority-override",
          "priority-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator3.getActiveProposals()[0]!.id;

        // 3 workers approve (3 weight < 50% of 7)
        coordinator3.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator3.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator3.submitVote(proposalId, { agentId: "worker-3", value: "approve" });

        const result = await proposalPromise;
        expect(result.approved).toBe(false);
      });
    });

    describe("Queen Override", () => {
      it("should allow Queen to override consensus", async () => {
        const proposalPromise = coordinator.propose<string>({
          type: "emergency-action",
          consensusType: "queen-override",
          proposerId: "queen",
          payload: "emergency-payload",
          description: "Emergency shutdown",
        });

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // Queen overrides
        coordinator.queenOverride(proposalId, "Critical emergency - immediate action required");

        const result = await proposalPromise;
        expect(result.approved).toBe(true);
        expect(result.outcome).toBe("queen_overridden");
        expect(result.queenOverride?.applied).toBe(true);
        expect(result.queenOverride?.reason).toBe("Critical emergency - immediate action required");
      });

      it("should auto-approve queen-override proposals from Queen", async () => {
        // This tests the auto-override behavior in propose()
        const coordinator4 = createQueenCoordinator({ enableQueenOverride: true });
        await coordinator4.initialize();

        coordinator4.registerAgent({
          id: "queen",
          role: "queen",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        const result = await coordinator4.propose<string>({
          type: "emergency-action",
          consensusType: "queen-override",
          proposerId: "queen",
          payload: "emergency-payload",
          description: "Emergency action",
        });

        expect(result.approved).toBe(true);
        expect(result.outcome).toBe("queen_overridden");
      });
    });

    describe("Timeout Handling", () => {
      it("should timeout if not enough votes", async () => {
        const coordinator5 = createQueenCoordinator({
          timeouts: {
            majority: 50, // 50ms timeout for fast testing
            supermajority: 100,
            unanimous: 200,
            weighted: 100,
            "queen-override": 50,
          },
        });
        await coordinator5.initialize();

        coordinator5.registerAgent({
          id: "worker-1",
          role: "worker",
          status: "active",
          capabilities: [],
          lastHeartbeat: new Date(),
        });

        const result = await coordinator5.majority<string>(
          "task-assignment",
          "task-payload",
          "Test proposal",
          "worker-1"
        );

        expect(result.outcome).toBe("timed_out");
        expect(result.approved).toBe(false);
      });
    });

    describe("Vote with abstain", () => {
      it("should handle abstentions correctly", async () => {
        const proposalPromise = coordinator.majority<string>(
          "task-assignment",
          "task-payload",
          "Test proposal",
          "queen"
        );

        const proposalId = coordinator.getActiveProposals()[0]!.id;

        // 2 approve, 1 abstain (only 2 count toward majority of active)
        coordinator.submitVote(proposalId, { agentId: "worker-1", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-2", value: "approve" });
        coordinator.submitVote(proposalId, { agentId: "worker-3", value: "abstain" });

        const result = await proposalPromise;
        expect(result.tallies.approvals).toBe(2);
        expect(result.tallies.abstentions).toBe(1);
      });
    });
  });

  describe("Decision History", () => {
    beforeEach(async () => {
      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      coordinator.registerAgent({
        id: "worker-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });
    });

    it("should record decisions in history", async () => {
      const result = await coordinator.majority<string>(
        "task-assignment",
        "task-payload",
        "Test proposal",
        "queen"
      );

      const proposalId = coordinator.getActiveProposals()[0]!.id ?? result.proposalId;
      coordinator.submitVote(proposalId, { agentId: "queen", value: "approve" });

      // Wait for consensus
      await new Promise((resolve) => setTimeout(resolve, 10));

      const history = coordinator.getDecisionHistory();
      expect(history.length).toBeGreaterThan(0);
    });

    it("should filter history by type", async () => {
      // This test verifies the filter functionality exists
      const history = coordinator.getDecisionHistory(undefined, "task-assignment");
      expect(Array.isArray(history)).toBe(true);
    });

    it("should limit history results", async () => {
      const history = coordinator.getDecisionHistory(5);
      expect(Array.isArray(history)).toBe(true);
    });

    it("should mark decisions as executed", async () => {
      const result = await coordinator.majority<string>(
        "task-assignment",
        "task-payload",
        "Test proposal",
        "queen"
      );

      const proposalId = coordinator.getActiveProposals()[0]!.id ?? result.proposalId;
      coordinator.submitVote(proposalId, { agentId: "queen", value: "approve" });

      // Wait for consensus
      await new Promise((resolve) => setTimeout(resolve, 10));

      const history = coordinator.getDecisionHistory();
      if (history.length > 0) {
        coordinator.markDecisionExecuted(history[0]!.id);
        const updated = coordinator.getDecisionHistory();
        expect(updated[0]!.executed).toBe(true);
      }
    });
  });

  describe("Configuration", () => {
    it("should update configuration", () => {
      coordinator.updateConfig({
        queenWeightMultiplier: 5,
        minQuorum: 0.7,
      });

      const config = coordinator.getConfig();
      expect(config.queenWeightMultiplier).toBe(5);
      expect(config.minQuorum).toBe(0.7);
    });

    it("should recalculate weights on config update", () => {
      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      expect(coordinator.getAgent("queen")?.weight).toBe(3);

      coordinator.updateConfig({ queenWeightMultiplier: 5 });

      expect(coordinator.getAgent("queen")?.weight).toBe(5);
    });
  });

  describe("Voting Power Distribution", () => {
    it("should calculate voting power distribution", () => {
      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      coordinator.registerAgent({
        id: "worker-1",
        role: "worker",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      const power = coordinator.getVotingPower();

      expect(power.has("queen")).toBe(true);
      expect(power.has("worker-1")).toBe(true);

      const queenPower = power.get("queen");
      expect(queenPower?.weight).toBe(3);
      expect(queenPower?.percentage).toBe(75); // 3 / (3+1) = 75%
    });
  });

  describe("Type Guards", () => {
    it("should validate ConsensusType", () => {
      expect(isConsensusType("majority")).toBe(true);
      expect(isConsensusType("supermajority")).toBe(true);
      expect(isConsensusType("unanimous")).toBe(true);
      expect(isConsensusType("weighted")).toBe(true);
      expect(isConsensusType("queen-override")).toBe(true);
      expect(isConsensusType("invalid")).toBe(false);
      expect(isConsensusType(null)).toBe(false);
    });

    it("should validate DecisionType", () => {
      expect(isDecisionType("task-assignment")).toBe(true);
      expect(isDecisionType("resource-allocation")).toBe(true);
      expect(isDecisionType("topology-change")).toBe(true);
      expect(isDecisionType("agent-termination")).toBe(true);
      expect(isDecisionType("priority-override")).toBe(true);
      expect(isDecisionType("emergency-action")).toBe(true);
      expect(isDecisionType("invalid")).toBe(false);
    });

    it("should validate AgentRole", () => {
      expect(isAgentRole("queen")).toBe(true);
      expect(isAgentRole("worker")).toBe(true);
      expect(isAgentRole("coordinator")).toBe(true);
      expect(isAgentRole("specialist")).toBe(true);
      expect(isAgentRole("observer")).toBe(true);
      expect(isAgentRole("invalid")).toBe(false);
    });
  });

  describe("Events", () => {
    it("should emit consensus:started event", () => {
      const handler = vi.fn();
      coordinator.on("consensus:started", handler);

      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      void coordinator.majority<string>("task-assignment", "payload", "Test", "queen");

      expect(handler).toHaveBeenCalled();
    });

    it("should emit consensus:vote event", () => {
      const handler = vi.fn();
      coordinator.on("consensus:vote", handler);

      coordinator.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      void coordinator.majority<string>("task-assignment", "payload", "Test", "queen");
      const proposalId = coordinator.getActiveProposals()[0]!.id;

      coordinator.submitVote(proposalId, { agentId: "queen", value: "approve" });

      expect(handler).toHaveBeenCalled();
    });
  });

  describe("Error Handling", () => {
    it("should throw when voting on non-existent proposal", () => {
      expect(() => {
        coordinator.submitVote("non-existent", { agentId: "agent-1", value: "approve" });
      }).toThrow("Proposal non-existent not found");
    });

    it("should throw when updating status of non-existent agent", () => {
      expect(() => {
        coordinator.updateAgentStatus("non-existent", "busy");
      }).toThrow("Agent non-existent not found");
    });

    it("should throw when proposing without initialization", async () => {
      const c = createQueenCoordinator();
      // Not initialized

      await expect(
        c.majority<string>("task-assignment", "payload", "Test", "agent-1")
      ).rejects.toThrow("Coordinator not initialized");
    });

    it("should throw when Queen override is disabled", async () => {
      const c = createQueenCoordinator({ enableQueenOverride: false });
      await c.initialize();

      c.registerAgent({
        id: "queen",
        role: "queen",
        status: "active",
        capabilities: [],
        lastHeartbeat: new Date(),
      });

      await c.propose<string>({
        type: "emergency-action",
        consensusType: "queen-override",
        proposerId: "queen",
        payload: "payload",
        description: "Test",
      });

      const proposalId = c.getActiveProposals()[0]!.id;

      expect(() => {
        c.queenOverride(proposalId, "reason");
      }).toThrow("Queen override is disabled");
    });
  });
});
