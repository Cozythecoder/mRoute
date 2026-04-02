import { describe, it, expect, beforeEach } from "vitest";
import {
  SparcOrchestrator,
  createSparcOrchestrator,
  SpecificationAgent,
  PseudocodeAgent,
  ArchitectureAgent,
  RefinementAgent,
  CompletionAgent,
  createSparcAgent,
  getSparcPhases,
  getNextSparcPhase,
  getPhaseDescription,
  isSparcPhase,
  isSparcAgentRole,
  type SpecificationInput,
  type SparcPhaseResult,
} from "../src/sparc/index.js";

describe("SPARC Methodology", () => {
  describe("Types and Utilities", () => {
    it("should validate SPARC phases", () => {
      expect(isSparcPhase("specification")).toBe(true);
      expect(isSparcPhase("pseudocode")).toBe(true);
      expect(isSparcPhase("architecture")).toBe(true);
      expect(isSparcPhase("refinement")).toBe(true);
      expect(isSparcPhase("completion")).toBe(true);
      expect(isSparcPhase("invalid")).toBe(false);
    });

    it("should get all SPARC phases in order", () => {
      const phases = getSparcPhases();
      expect(phases).toEqual([
        "specification",
        "pseudocode",
        "architecture",
        "refinement",
        "completion",
      ]);
    });

    it("should get next phase correctly", () => {
      expect(getNextSparcPhase("specification")).toBe("pseudocode");
      expect(getNextSparcPhase("pseudocode")).toBe("architecture");
      expect(getNextSparcPhase("architecture")).toBe("refinement");
      expect(getNextSparcPhase("refinement")).toBe("completion");
      expect(getNextSparcPhase("completion")).toBeNull();
    });

    it("should get phase descriptions", () => {
      expect(getPhaseDescription("specification")).toContain("requirements");
      expect(getPhaseDescription("pseudocode")).toContain("algorithm");
      expect(getPhaseDescription("architecture")).toContain("structure");
      expect(getPhaseDescription("refinement")).toContain("improve");
      expect(getPhaseDescription("completion")).toContain("Verify");
    });

    it("should validate agent roles", () => {
      expect(isSparcAgentRole("specification_agent")).toBe(true);
      expect(isSparcAgentRole("pseudocode_agent")).toBe(true);
      expect(isSparcAgentRole("architecture_agent")).toBe(true);
      expect(isSparcAgentRole("refinement_agent")).toBe(true);
      expect(isSparcAgentRole("completion_agent")).toBe(true);
      expect(isSparcAgentRole("reviewer")).toBe(true);
      expect(isSparcAgentRole("coordinator")).toBe(true);
      expect(isSparcAgentRole("invalid")).toBe(false);
    });
  });

  describe("Agents", () => {
    it("should create SpecificationAgent", () => {
      const agent = new SpecificationAgent();
      expect(agent.getInfo().role).toBe("specification_agent");
      expect(agent.getCapabilities()).toContain("requirements_analysis");
      expect(agent.getStatus()).toBe("idle");
    });

    it("should create PseudocodeAgent", () => {
      const agent = new PseudocodeAgent();
      expect(agent.getInfo().role).toBe("pseudocode_agent");
      expect(agent.getCapabilities()).toContain("algorithm_design");
    });

    it("should create ArchitectureAgent", () => {
      const agent = new ArchitectureAgent();
      expect(agent.getInfo().role).toBe("architecture_agent");
      expect(agent.getCapabilities()).toContain("system_design");
    });

    it("should create RefinementAgent", () => {
      const agent = new RefinementAgent();
      expect(agent.getInfo().role).toBe("refinement_agent");
      expect(agent.getCapabilities()).toContain("code_optimization");
    });

    it("should create CompletionAgent", () => {
      const agent = new CompletionAgent();
      expect(agent.getInfo().role).toBe("completion_agent");
      expect(agent.getCapabilities()).toContain("verification");
    });

    it("should create agents via factory", () => {
      const specAgent = createSparcAgent("specification_agent");
      expect(specAgent.getInfo().role).toBe("specification_agent");

      const pseudoAgent = createSparcAgent("pseudocode_agent");
      expect(pseudoAgent.getInfo().role).toBe("pseudocode_agent");
    });

    it("should update agent status", () => {
      const agent = new SpecificationAgent();
      agent.setStatus("busy");
      expect(agent.getStatus()).toBe("busy");
      agent.setStatus("idle");
      expect(agent.getStatus()).toBe("idle");
    });
  });

  describe("Orchestrator", () => {
    let orchestrator: SparcOrchestrator;

    beforeEach(async () => {
      orchestrator = createSparcOrchestrator({
        enableReviews: false,
        maxRefinementIterations: 1,
      });
      await orchestrator.initialize();
    });

    it("should create orchestrator with default config", () => {
      const defaultOrchestrator = createSparcOrchestrator();
      expect(defaultOrchestrator.getConfig().qualityThreshold).toBe(0.85);
      expect(defaultOrchestrator.getConfig().maxRefinementIterations).toBe(3);
    });

    it("should create orchestrator with custom config", () => {
      const customOrchestrator = createSparcOrchestrator({
        qualityThreshold: 0.9,
        maxRefinementIterations: 5,
      });
      expect(customOrchestrator.getConfig().qualityThreshold).toBe(0.9);
      expect(customOrchestrator.getConfig().maxRefinementIterations).toBe(5);
    });

    it("should initialize and shutdown", async () => {
      const testOrchestrator = createSparcOrchestrator();

      let initialized = false;
      testOrchestrator.on("initialized", () => {
        initialized = true;
      });

      await testOrchestrator.initialize();
      expect(initialized).toBe(true);

      let shutdown = false;
      testOrchestrator.on("shutdown", () => {
        shutdown = true;
      });

      await testOrchestrator.shutdown();
      expect(shutdown).toBe(true);
    });

    it("should get orchestrator stats", () => {
      const stats = orchestrator.getStats();
      expect(stats.totalAgents).toBe(7); // 5 SPARC agents + reviewer + coordinator
      expect(stats.totalWorkflows).toBe(0);
    });

    it("should get agents by role", () => {
      const specAgents = orchestrator.getAgentsByRole("specification_agent");
      expect(specAgents.length).toBe(1);
      expect(specAgents[0]!.role).toBe("specification_agent");
    });

    it("should update config", () => {
      orchestrator.updateConfig({ qualityThreshold: 0.95 });
      expect(orchestrator.getConfig().qualityThreshold).toBe(0.95);
    });

    it("should get default agents", () => {
      const specAgent = orchestrator.getAgent("specification_agent");
      expect(specAgent).toBeDefined();
      expect(specAgent?.role).toBe("specification_agent");

      const pseudoAgent = orchestrator.getAgent("pseudocode_agent");
      expect(pseudoAgent).toBeDefined();

      const archAgent = orchestrator.getAgent("architecture_agent");
      expect(archAgent).toBeDefined();

      const refinementAgent = orchestrator.getAgent("refinement_agent");
      expect(refinementAgent).toBeDefined();

      const completionAgent = orchestrator.getAgent("completion_agent");
      expect(completionAgent).toBeDefined();
    });

    it("should track workflow lifecycle", async () => {
      const events: string[] = [];

      orchestrator.on("workflow:started", () => events.push("started"));
      orchestrator.on("workflow:phase:started", ({ phase }) => events.push(`phase:${phase}`));
      orchestrator.on("workflow:phase:completed", ({ phase }) => events.push(`phase-complete:${phase}`));
      orchestrator.on("workflow:completed", () => events.push("completed"));

      const input: SpecificationInput = {
        requirements: "Create a simple API endpoint for user authentication",
        context: "Part of a larger user management system",
        constraints: ["Must use JWT tokens", "Must handle rate limiting"],
        successCriteria: ["Secure login", "Token refresh", "Logout"],
      };

      const workflowId = await orchestrator.startWorkflow("auth-api", input);

      // Wait for workflow to complete
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(workflowId).toBeDefined();
      expect(workflowId.startsWith("sparc_")).toBe(true);

      const workflow = orchestrator.getWorkflow(workflowId);
      expect(workflow).toBeDefined();
      expect(workflow?.name).toBe("auth-api");

      // Check events were fired
      expect(events).toContain("started");
    });

    it("should pause and resume workflows", async () => {
      const input: SpecificationInput = {
        requirements: "Test workflow",
      };

      const workflowId = await orchestrator.startWorkflow("test", input);
      await new Promise((resolve) => setTimeout(resolve, 50));

      orchestrator.pauseWorkflow(workflowId);
      const paused = orchestrator.getWorkflow(workflowId);
      expect(paused?.status).toBe("paused");

      orchestrator.resumeWorkflow(workflowId);
      const resumed = orchestrator.getWorkflow(workflowId);
      expect(resumed?.status).toBe("running");
    });

    it("should list all workflows", async () => {
      const before = orchestrator.getAllWorkflows();
      const beforeCount = before.length;

      const input: SpecificationInput = {
        requirements: "Another test",
      };

      await orchestrator.startWorkflow("another-test", input);

      const after = orchestrator.getAllWorkflows();
      expect(after.length).toBe(beforeCount + 1);
    });
  });

  describe("Agent Execution", () => {
    it("should execute specification agent", async () => {
      const agent = new SpecificationAgent();
      const input: SpecificationInput = {
        requirements: "Build a todo list app",
        successCriteria: ["Add tasks", "Mark complete", "Delete tasks"],
      };

      const context = { workflowId: "test-1", phase: "specification" };
      const result = await agent.execute(input, context);

      expect(result.problemStatement).toBe("Build a todo list app");
      expect(result.goals).toContain("Add tasks");
      expect(result.goals).toContain("Mark complete");
      expect(result.goals).toContain("Delete tasks");
      expect(result.functionalRequirements.length).toBeGreaterThan(0);
      expect(result.nonFunctionalRequirements.length).toBeGreaterThan(0);
    });

    it("should execute pseudocode agent", async () => {
      const agent = new PseudocodeAgent();
      const input = {
        specification: {
          problemStatement: "Sort an array",
          functionalRequirements: ["Sort in ascending order", "Handle duplicates"],
          goals: ["Efficient sorting"],
          specification: "Test spec",
          nonFunctionalRequirements: [],
          constraints: [],
          successMetrics: [],
          risks: [],
          openQuestions: [],
        },
        language: "typescript",
      };

      const context = { workflowId: "test-2", phase: "pseudocode" };
      const result = await agent.execute(input, context);

      expect(result.algorithmOverview).toContain("algorithm");
      expect(result.steps.length).toBeGreaterThan(0);
      expect(result.timeComplexity).toBeDefined();
      expect(result.spaceComplexity).toBeDefined();
      expect(result.dataStructures.length).toBeGreaterThan(0);
    });

    it("should execute architecture agent", async () => {
      const agent = new ArchitectureAgent();
      const input = {
        specification: {
          problemStatement: "Build a web API",
          functionalRequirements: ["CRUD operations"],
          goals: ["Scalable API"],
          specification: "Test spec",
          nonFunctionalRequirements: [],
          constraints: [],
          successMetrics: [],
          risks: [],
          openQuestions: [],
        },
        pseudocode: {
          algorithmOverview: "API processing",
          steps: [],
          timeComplexity: "O(n)",
          spaceComplexity: "O(n)",
          dataStructures: [],
          algorithms: [],
          controlFlow: "Sequential",
        },
      };

      const context = { workflowId: "test-3", phase: "architecture" };
      const result = await agent.execute(input, context);

      expect(result.systemOverview).toBeDefined();
      expect(result.pattern).toBeDefined();
      expect(result.components.length).toBeGreaterThan(0);
      expect(result.dataFlow).toBeDefined();
    });

    it("should execute refinement agent", async () => {
      const agent = new RefinementAgent();
      const input = {
        specification: {
          problemStatement: "Optimize code",
          functionalRequirements: [],
          goals: [],
          specification: "Test spec",
          nonFunctionalRequirements: [],
          constraints: [],
          successMetrics: [],
          risks: [],
          openQuestions: [],
        },
        pseudocode: {
          algorithmOverview: "Algorithm",
          steps: [],
          timeComplexity: "O(n)",
          spaceComplexity: "O(n)",
          dataStructures: [],
          algorithms: [],
          controlFlow: "Sequential",
        },
        architecture: {
          systemOverview: "System",
          pattern: "Clean",
          components: [],
          dataFlow: "Flow",
          apiContracts: [],
          techStack: [],
          scalability: "Scale",
          security: "Secure",
        },
        focusAreas: ["performance", "readability"] as ("performance" | "testing" | "security" | "readability" | "maintainability")[],
      };

      const context = { workflowId: "test-4", phase: "refinement", iteration: 1 };
      const result = await agent.execute(input, context);

      expect(result.optimizedImplementation).toBeDefined();
      expect(result.iterations.length).toBeGreaterThan(0);
      expect(result.qualityMetrics).toBeDefined();
      expect(result.qualityMetrics.readability).toBeGreaterThan(0);
    });

    it("should execute completion agent", async () => {
      const agent = new CompletionAgent();
      const input = {
        specification: {
          problemStatement: "Complete project",
          functionalRequirements: [],
          goals: [],
          specification: "Test spec",
          nonFunctionalRequirements: [],
          constraints: [],
          successMetrics: ["Feature works"],
          risks: [],
          openQuestions: [],
        },
        pseudocode: {
          algorithmOverview: "Algorithm",
          steps: [],
          timeComplexity: "O(1)",
          spaceComplexity: "O(1)",
          dataStructures: [],
          algorithms: [],
          controlFlow: "Simple",
        },
        architecture: {
          systemOverview: "System",
          pattern: "Simple",
          components: [],
          dataFlow: "Direct",
          apiContracts: [],
          techStack: [],
          scalability: "N/A",
          security: "Basic",
        },
        refinement: {
          optimizedImplementation: "final code",
          iterations: [],
          performanceGains: [],
          qualityMetrics: {
            readability: 0.9,
            efficiency: 0.9,
            maintainability: 0.9,
            testability: 0.9,
            security: 0.9,
          },
          testPlan: "Test plan",
          documentationUpdates: [],
        },
        code: "console.log('hello');",
      };

      const context = { workflowId: "test-5", phase: "completion" };
      const result = await agent.execute(input, context);

      expect(result.deliverable).toBeDefined();
      expect(result.verificationResults.length).toBeGreaterThan(0);
      expect(typeof result.qualityScore).toBe("number");
      expect(result.handoffDocument).toBeDefined();
    });
  });
});
