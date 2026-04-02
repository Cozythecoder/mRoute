/**
 * Intent Parser Tests
 * Comprehensive test suite for the enterprise-grade NLP intent parser
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  IntentParser,
  createIntentParser,
  parseIntent,
  parseIntentWithAlternatives,
  type Intent,
  type IntentPattern,
} from "../../src/nlp/index.js";

describe("IntentParser", () => {
  let parser: IntentParser;

  beforeEach(() => {
    parser = createIntentParser();
  });

  describe("Basic Parsing", () => {
    it("should parse swarm research intents", () => {
      const intent = parser.parse("use swarm to research quantum computing");
      expect(intent.system).toBe("swarm");
      expect(intent.action).toBe("research");
      expect(intent.entities.topic).toBe("quantum computing");
      expect(intent.confidence).toBeGreaterThan(0.8);
    });

    it("should parse swarm research with agent count and depth", () => {
      const intent = parser.parse("use swarm to research quantum computing with 5 agents depth 3");
      expect(intent.system).toBe("swarm");
      expect(intent.action).toBe("research");
      expect(intent.entities.topic).toBe("quantum computing");
      expect(intent.entities.agents).toBe(5);
      expect(intent.entities.depth).toBe(3);
    });

    it("should parse swarm spawn intents", () => {
      const intent = parser.parse("spawn 5 agents to review this PR");
      expect(intent.system).toBe("swarm");
      expect(intent.action).toBe("spawn");
      expect(intent.entities.agents).toBe(5);
      expect(intent.entities.task).toBe("review this pr");
    });

    it("should parse swarm spawn with default agent count", () => {
      const intent = parser.parse("create agents to refactor code");
      expect(intent.system).toBe("swarm");
      expect(intent.action).toBe("spawn");
      expect(intent.entities.agents).toBe(3);
      expect(intent.entities.task).toBe("refactor code");
    });

    it("should parse agent fix intents", () => {
      const intent = parser.parse("fix the bug in login.ts");
      expect(intent.system).toBe("agent");
      expect(intent.action).toBe("fix");
      expect(intent.entities.target).toBe("login.ts");
      expect(intent.entities.type).toBe("debugger");
    });

    it("should parse agent code intents", () => {
      const intent = parser.parse("write a function to parse JSON");
      expect(intent.system).toBe("agent");
      expect(intent.action).toBe("code");
      expect(intent.entities.task).toBe("function to parse json");
      expect(intent.entities.type).toBe("coder");
    });

    it("should parse batch refactor intents", () => {
      const intent = parser.parse("batch refactor all components");
      expect(intent.system).toBe("batch");
      expect(intent.action).toBe("refactor");
      expect(intent.entities.target).toBe("all components");
    });

    it("should parse sparc build intents", () => {
      const intent = parser.parse("use sparc to build auth system");
      expect(intent.system).toBe("sparc");
      expect(intent.action).toBe("execute");
      expect(intent.entities.specification).toBe("auth system");
    });

    it("should parse tool grep intents", () => {
      const intent = parser.parse("search for TODO in src/");
      expect(intent.system).toBe("tool");
      expect(intent.action).toBe("grep");
      expect(intent.entities.pattern).toBe("todo");
      expect(intent.entities.path).toBe("src/");
    });

    it("should parse tool read file intents", () => {
      const intent = parser.parse("read package.json");
      expect(intent.system).toBe("tool");
      expect(intent.action).toBe("readFile");
      expect(intent.entities.path).toBe("package.json");
    });

    it("should fallback to chat for general queries", () => {
      const intent = parser.parse("What is the weather today?");
      expect(intent.system).toBe("chat");
      expect(intent.action).toBe("complete");
      expect(intent.confidence).toBeGreaterThan(0);
    });
  });

  describe("Alternative Interpretations", () => {
    it("should return alternatives for ambiguous inputs", () => {
      const intent = parser.parseWithAlternatives("use swarm to research quantum computing with agents");

      expect(intent.system).toBe("swarm");
      expect(intent.alternatives).toBeDefined();
      expect(intent.alternatives!.length).toBeGreaterThan(0);
    });

    it("should limit alternatives to maxAlternatives", () => {
      const limitedParser = createIntentParser({ maxAlternatives: 2 });
      const intent = limitedParser.parseWithAlternatives("create a new function");

      expect(intent.alternatives).toBeDefined();
      expect(intent.alternatives!.length).toBeLessThanOrEqual(2);
    });

    it("should include confidence scores for alternatives", () => {
      const intent = parser.parseWithAlternatives("optimize the code");

      if (intent.alternatives && intent.alternatives.length > 0) {
        for (const alt of intent.alternatives) {
          expect(alt.confidence).toBeGreaterThanOrEqual(0);
          expect(alt.confidence).toBeLessThanOrEqual(1);
          expect(alt.confidence).toBeLessThan(intent.confidence);
        }
      }
    });
  });

  describe("Confidence Scoring", () => {
    it("should assign higher confidence to exact matches", () => {
      const exactIntent = parser.parse("fix the bug in login.ts");
      const vagueIntent = parser.parse("fix");

      expect(exactIntent.confidence).toBeGreaterThan(vagueIntent.confidence);
    });

    it("should assign higher confidence when entities are fully extracted", () => {
      const fullIntent = parser.parse("spawn 5 agents to review code");
      const partialIntent = parser.parse("spawn agents");

      expect(fullIntent.confidence).toBeGreaterThanOrEqual(partialIntent.confidence);
    });

    it("should penalize very short inputs", () => {
      const shortIntent = parser.parse("fix");
      expect(shortIntent.confidence).toBeLessThan(0.9);
    });

    it("should cap confidence at 1.0", () => {
      const intent = parser.parse("use swarm to research quantum computing with 10 agents depth 5");
      expect(intent.confidence).toBeLessThanOrEqual(1);
    });
  });

  describe("Entity Extraction", () => {
    it("should extract all entities from complex swarm research", () => {
      const intent = parser.parse("use swarm to research machine learning with 8 agents depth 2");
      expect(intent.entities.topic).toBe("machine learning");
      expect(intent.entities.agents).toBe(8);
      expect(intent.entities.depth).toBe(2);
    });

    it("should handle optional entities gracefully", () => {
      const intent = parser.parse("use swarm to research AI");
      expect(intent.entities.topic).toBe("ai");
      expect(intent.entities.agents).toBeUndefined();
      expect(intent.entities.depth).toBeUndefined();
    });

    it("should extract numeric values correctly", () => {
      const intent = parser.parse("spawn 15 agents to handle the load");
      expect(intent.entities.agents).toBe(15);
      expect(typeof intent.entities.agents).toBe("number");
    });

    it("should handle file paths in tool commands", () => {
      const intent = parser.parse("read src/components/Button.tsx");
      expect(intent.entities.path).toBe("src/components/button.tsx");
    });

    it("should extract search patterns with quotes", () => {
      const intent = parser.parse('search for "TODO: fix this" in src/');
      expect(intent.entities.pattern).toBe("todo: fix this");
    });
  });

  describe("Custom Patterns", () => {
    it("should support custom pattern registration", () => {
      const customPattern: IntentPattern = {
        name: "custom_deploy",
        regex: /deploy\s+(.+?)\s+to\s+(.+)/i,
        system: "agent",
        action: "deploy",
        extract: (m) => ({
          service: m[1],
          environment: m[2],
        }),
        priority: 150,
        examples: ["deploy api to production"],
      };

      parser.registerPattern(customPattern);
      const intent = parser.parse("deploy auth-service to staging");

      expect(intent.system).toBe("agent");
      expect(intent.action).toBe("deploy");
      expect(intent.entities.service).toBe("auth-service");
      expect(intent.entities.environment).toBe("staging");
    });

    it("should sort patterns by priority", () => {
      const lowPriority: IntentPattern = {
        name: "low_priority",
        regex: /test\s+(.+)/i,
        system: "batch",
        action: "lowTest",
        extract: (m) => ({ target: m[1] }),
        priority: 10,
        examples: ["test something"],
      };

      const highPriority: IntentPattern = {
        name: "high_priority",
        regex: /test\s+(.+)/i,
        system: "scenario",
        action: "highTest",
        extract: (m) => ({ target: m[1] }),
        priority: 100,
        examples: ["test something"],
      };

      parser.registerPattern(lowPriority);
      parser.registerPattern(highPriority);

      const intent = parser.parse("test functionality");
      expect(intent.system).toBe("scenario");
      expect(intent.action).toBe("highTest");
    });

    it("should allow pattern unregistration", () => {
      parser.unregisterPattern("swarm_research_simple");
      parser.unregisterPattern("swarm_research_with_agents");
      const intent = parser.parse("use agents to research AI");

      // Without swarm patterns, "research AI" may match tool_grep or chat
      expect(["chat", "tool"]).toContain(intent.system);
    });
  });

  describe("Batch Parsing", () => {
    it("should parse multiple inputs", () => {
      const inputs = [
        "fix the bug in login.ts",
        "spawn 3 agents to review",
        "use sparc to build auth",
      ];

      const results = parser.parseBatch(inputs);

      expect(results).toHaveLength(3);
      expect(results[0]!.system).toBe("agent");
      expect(results[1]!.system).toBe("swarm");
      expect(results[2]!.system).toBe("sparc");
    });

    it("should handle empty batch", () => {
      const results = parser.parseBatch([]);
      expect(results).toHaveLength(0);
    });

    it("should handle single item batch", () => {
      const results = parser.parseBatch(["read config.json"]);
      expect(results).toHaveLength(1);
      expect(results[0]!.system).toBe("tool");
    });
  });

  describe("Intent Validation", () => {
    it("should validate valid intents", () => {
      const intent: Intent = {
        system: "swarm",
        action: "research",
        confidence: 0.9,
        entities: { topic: "AI", agents: 5 },
        raw: "research AI with 5 agents",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it("should reject invalid systems", () => {
      const intent: Intent = {
        system: "invalid" as any,
        action: "test",
        confidence: 0.9,
        entities: {},
        raw: "test",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("Invalid system: invalid");
    });

    it("should reject empty actions", () => {
      const intent: Intent = {
        system: "agent",
        action: "",
        confidence: 0.9,
        entities: {},
        raw: "test",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("Action is required");
    });

    it("should reject out of range confidence", () => {
      const intent: Intent = {
        system: "agent",
        action: "test",
        confidence: 1.5,
        entities: {},
        raw: "test",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("Confidence must be between 0 and 1, got 1.5");
    });

    it("should validate swarm agent count", () => {
      const intent: Intent = {
        system: "swarm",
        action: "spawn",
        confidence: 0.9,
        entities: { agents: 150 },
        raw: "spawn 150 agents",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("Invalid agents count: 150. Must be between 1 and 100");
    });

    it("should require topic for swarm research", () => {
      const intent: Intent = {
        system: "swarm",
        action: "research",
        confidence: 0.9,
        entities: {},
        raw: "research",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("Research action requires a topic");
    });

    it("should require path for tool readFile", () => {
      const intent: Intent = {
        system: "tool",
        action: "readFile",
        confidence: 0.9,
        entities: {},
        raw: "read file",
      };

      const validation = parser.validate(intent);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain("readFile action requires a path");
    });
  });

  describe("Case Insensitivity", () => {
    it("should handle uppercase input", () => {
      const intent = parser.parse("FIX THE BUG IN LOGIN.TS");
      expect(intent.system).toBe("agent");
      expect(intent.action).toBe("fix");
    });

    it("should handle mixed case input", () => {
      const intent = parser.parse("Spawn 5 Agents To Review Code");
      expect(intent.system).toBe("swarm");
      expect(intent.action).toBe("spawn");
      expect(intent.entities.agents).toBe(5);
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty strings", () => {
      const intent = parser.parse("");
      expect(intent.system).toBe("chat");
      expect(intent.action).toBe("complete");
    });

    it("should handle whitespace-only input", () => {
      const intent = parser.parse("   \t\n  ");
      expect(intent.system).toBe("chat");
    });

    it("should handle special characters in patterns", () => {
      const intent = parser.parse('search for "TODO: fix *this*" in src/');
      expect(intent.system).toBe("tool");
      expect(intent.entities.pattern).toContain("todo: fix");
    });

    it("should handle unicode input", () => {
      const intent = parser.parse("use swarm to research 量子计算 with 3 agents");
      expect(intent.system).toBe("swarm");
      expect(intent.entities.topic).toContain("量子计算");
    });
  });

  describe("Pattern Management", () => {
    it("should list all registered patterns", () => {
      const patterns = parser.listPatterns();
      expect(patterns.length).toBeGreaterThan(10);

      const systems = new Set(patterns.map((p) => p.system));
      expect(systems.has("swarm")).toBe(true);
      expect(systems.has("agent")).toBe(true);
      expect(systems.has("batch")).toBe(true);
      expect(systems.has("sparc")).toBe(true);
      expect(systems.has("tool")).toBe(true);
      expect(systems.has("chat")).toBe(true);
    });

    it("should return parser statistics", () => {
      const stats = parser.getStats();
      expect(stats.totalPatterns).toBeGreaterThan(10);
      expect(stats.fallbackProvider).toBeNull();
      expect(stats.confidenceThreshold).toBe(0.5);
      expect(Object.keys(stats.systems).length).toBeGreaterThan(0);
    });
  });

  describe("Configuration Options", () => {
    it("should respect confidence threshold", () => {
      const strictParser = createIntentParser({ confidenceThreshold: 0.95 });
      const intent = strictParser.parse("fix bug");

      // Short input with threshold 0.95 should fall back to chat
      expect(intent.system).toBe("chat");
    });

    it("should support custom patterns in constructor", () => {
      const customPattern: IntentPattern = {
        name: "custom_test",
        regex: /custom\s+test/i,
        system: "chat",
        action: "custom",
        extract: () => ({}),
        priority: 200,
        examples: ["custom test"],
      };

      const customParser = createIntentParser({ customPatterns: [customPattern] });
      const intent = customParser.parse("custom test");

      expect(intent.system).toBe("chat");
      expect(intent.action).toBe("custom");
    });
  });

  describe("All Pattern Categories", () => {
    describe("Swarm Patterns", () => {
      it.each([
        ["swarm_research", "use swarm to research AI with 5 agents depth 3", "swarm", "research"],
        ["swarm_spawn", "spawn 10 agents to process data", "swarm", "spawn"],
        ["swarm_coordinate", "coordinate the swarm to analyze", "swarm", "coordinate"],
        ["swarm_distribute", "distribute work across 5 agents", "swarm", "distribute"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });

    describe("Agent Patterns", () => {
      it.each([
        ["agent_fix", "fix the bug in auth.ts", "agent", "fix"],
        ["agent_code", "write a new API endpoint", "agent", "code"],
        ["agent_review", "review the code in src/", "agent", "review"],
        ["agent_explain", "explain how this works", "agent", "explain"],
        ["agent_optimize", "optimize the database queries", "agent", "optimize"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });

    describe("Batch Patterns", () => {
      it.each([
        ["batch_refactor", "batch refactor all components", "batch", "refactor"],
        ["batch_test", "batch test all endpoints", "batch", "test"],
        ["batch_format", "batch format all files", "batch", "format"],
        ["batch_update", "batch update dependencies", "batch", "update"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });

    describe("SPARC Patterns", () => {
      it.each([
        ["sparc_build", "use sparc to build auth system", "sparc", "execute"],
        ["sparc_spec", "generate sparc specification for payments", "sparc", "spec"],
        ["sparc_architect", "design the system architecture for auth", "sparc", "architect"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });

    describe("Scenario Patterns", () => {
      it.each([
        ["scenario_run", 'run scenario "load test"', "scenario", "run"],
        ["scenario_simulate", "simulate high load conditions", "scenario", "simulate"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });

    describe("Tool Patterns", () => {
      it.each([
        ["tool_grep", "search for TODO in src/", "tool", "grep"],
        ["tool_file", "read package.json", "tool", "readFile"],
        ["tool_write", "save file test.ts with hello world", "tool", "writeFile"],
        ["tool_edit", "modify file config.json by adding port 3000", "tool", "editFile"],
        ["tool_glob", "list files matching *.ts", "tool", "glob"],
        ["tool_exec", 'run command "npm test"', "tool", "execute"],
      ])("%s pattern should work", (_, input, expectedSystem, expectedAction) => {
        const intent = parser.parse(input);
        expect(intent.system).toBe(expectedSystem);
        expect(intent.action).toBe(expectedAction);
      });
    });
  });
});

describe("Quick Parse Functions", () => {
  it("parseIntent should work without creating parser", () => {
    const intent = parseIntent("fix the bug in login.ts");
    expect(intent.system).toBe("agent");
    expect(intent.action).toBe("fix");
  });

  it("parseIntentWithAlternatives should work without creating parser", () => {
    const intent = parseIntentWithAlternatives("create a new function");
    expect(intent.system).toBeDefined();
    expect(intent.alternatives).toBeDefined();
  });
});

describe("LLM Fallback (Placeholder)", () => {
  it("should have placeholder implementation", async () => {
    const parser = createIntentParser({ fallbackProvider: "claude" });

    // Should not throw, just warn and fall back to regex
    const intent = await parser.parseWithLLM("some complex query", "claude");
    expect(intent.system).toBeDefined();
    expect(intent.action).toBeDefined();
  });
});
