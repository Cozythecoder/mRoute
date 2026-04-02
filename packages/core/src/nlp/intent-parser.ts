/**
 * Enterprise Intent Parser
 * Production-grade NLP system with pattern matching, entity extraction, and confidence scoring
 */

/**
 * Supported intent systems
 */
export type IntentSystem = "swarm" | "agent" | "batch" | "sparc" | "scenario" | "chat" | "tool";

/**
 * Intent classification result
 */
export interface Intent {
  /** Target system for this intent */
  system: IntentSystem;
  /** Action to perform within the system */
  action: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Extracted entities from the input */
  entities: Record<string, unknown>;
  /** Original raw input */
  raw: string;
  /** Alternative interpretations */
  alternatives?: Intent[];
}

/**
 * Pattern definition for intent matching
 */
export interface IntentPattern {
  /** Unique pattern name */
  name: string;
  /** RegExp to match against input */
  regex: RegExp;
  /** Target system */
  system: IntentSystem;
  /** Action to trigger */
  action: string;
  /** Entity extraction function */
  extract: (matches: RegExpMatchArray) => Record<string, unknown>;
  /** Priority (higher = checked first) */
  priority: number;
  /** Training examples for validation */
  examples: string[];
}

/**
 * Intent parser options
 */
export interface IntentParserOptions {
  /** Provider for LLM fallback */
  fallbackProvider?: "claude" | "openai" | null;
  /** Custom patterns to register */
  customPatterns?: IntentPattern[];
  /** Minimum confidence threshold */
  confidenceThreshold?: number;
  /** Maximum alternatives to return */
  maxAlternatives?: number;
}

/**
 * Enterprise-grade intent parser with pattern matching, entity extraction, and confidence scoring
 */
export class IntentParser {
  private patterns: IntentPattern[] = [];
  private fallbackProvider: "claude" | "openai" | null = null;
  private confidenceThreshold: number;
  private maxAlternatives: number;

  constructor(options?: IntentParserOptions) {
    this.fallbackProvider = options?.fallbackProvider ?? null;
    this.confidenceThreshold = options?.confidenceThreshold ?? 0.5;
    this.maxAlternatives = options?.maxAlternatives ?? 3;
    this.registerDefaultPatterns();
    if (options?.customPatterns) {
      options.customPatterns.forEach((p) => this.registerPattern(p));
    }
  }

  /**
   * Register all default intent patterns
   */
  private registerDefaultPatterns(): void {
    // SWARM patterns - Use more specific patterns with greedy matching for topic
    this.registerPattern({
      name: "swarm_research_with_agents",
      regex: /(?:use\s+)?(?:swarm|agents?)\s+(?:to\s+)?(?:research|investigate|analyze|study|explore)\s+(.+?)\s+with\s+(\d+)\s+agents?(?:\s+depth\s+(\d+))?/i,
      system: "swarm",
      action: "research",
      extract: (m) => ({
        topic: m[1]?.trim(),
        agents: parseInt(m[2]!, 10),
        depth: m[3] ? parseInt(m[3], 10) : undefined,
      }),
      priority: 102,
      examples: [
        "use swarm to research quantum computing with 5 agents depth 3",
        "research Rust async with 8 agents",
      ],
    });

    this.registerPattern({
      name: "swarm_research_simple",
      regex: /(?:use\s+)?(?:swarm|agents?)\s+(?:to\s+)?(?:research|investigate|analyze|study|explore)\s+(.+)/i,
      system: "swarm",
      action: "research",
      extract: (m) => ({
        topic: m[1]?.trim(),
        agents: undefined,
        depth: undefined,
      }),
      priority: 101,
      examples: [
        "use swarm to research quantum computing",
        "analyze market trends using agents",
      ],
    });

    this.registerPattern({
      name: "swarm_spawn",
      regex: /(?:spawn|create|deploy)\s+(?:(\d+)\s+)?(?:agents?|workers?)\s+(?:to\s+)?(.+)/i,
      system: "swarm",
      action: "spawn",
      extract: (m) => ({
        agents: m[1] ? parseInt(m[1], 10) : 3,
        task: m[2]?.trim(),
      }),
      priority: 95,
      examples: [
        "spawn 5 agents to review this PR",
        "create 3 workers to refactor code",
        "deploy agents to analyze codebase",
      ],
    });

    this.registerPattern({
      name: "swarm_coordinate",
      regex: /(?:coordinate|orchestrate|manage)\s+(?:the\s+)?(?:swarm|agents?)\s+(?:to\s+)?(.+)/i,
      system: "swarm",
      action: "coordinate",
      extract: (m) => ({
        task: m[1]?.trim(),
      }),
      priority: 94,
      examples: [
        "coordinate the swarm to process data",
        "orchestrate agents for code review",
      ],
    });

    this.registerPattern({
      name: "swarm_distribute",
      regex: /(?:distribute|parallel|fan\s*out)\s+(.+?)\s+(?:across|to)\s+(?:(\d+)\s+)?(?:agents?|workers?)/i,
      system: "swarm",
      action: "distribute",
      extract: (m) => ({
        task: m[1]?.trim(),
        agents: m[2] ? parseInt(m[2], 10) : undefined,
      }),
      priority: 93,
      examples: [
        "distribute tests across 5 agents",
        "fan out analysis to workers",
      ],
    });

    // AGENT patterns
    this.registerPattern({
      name: "agent_fix",
      regex: /(?:fix|debug|solve)\s+(?:the\s+)?(?:bug|issue|problem|error)\s+(?:in\s+)?(.+)/i,
      system: "agent",
      action: "fix",
      extract: (m) => ({
        target: m[1]?.trim(),
        type: "debugger",
      }),
      priority: 90,
      examples: ["fix the bug in login.ts", "debug authentication issue"],
    });

    this.registerPattern({
      name: "agent_code",
      regex: /(?:write|create|implement|add)\s+(?:a\s+)?(?:new\s+)?(.+)/i,
      system: "agent",
      action: "code",
      extract: (m) => ({
        task: m[1]?.trim(),
        type: "coder",
      }),
      priority: 89,
      examples: ["write a function to parse JSON", "implement auth middleware"],
    });

    this.registerPattern({
      name: "agent_review",
      regex: /(?:review|audit|inspect)\s+(?:the\s+)?(?:code|file|pr|pull\s*request)?\s*(.+)?/i,
      system: "agent",
      action: "review",
      extract: (m) => ({
        target: m[1]?.trim() || "current",
        type: "reviewer",
      }),
      priority: 88,
      examples: ["review the code", "audit security in auth.ts", "inspect PR changes"],
    });

    this.registerPattern({
      name: "agent_explain",
      regex: /(?:explain|describe|clarify|tell\s+me\s+about)\s+(.+)/i,
      system: "agent",
      action: "explain",
      extract: (m) => ({
        topic: m[1]?.trim(),
        type: "explainer",
      }),
      priority: 87,
      examples: ["explain this code", "describe the architecture", "clarify how this works"],
    });

    this.registerPattern({
      name: "agent_optimize",
      regex: /(?:optimize|improve|enhance|tune|refine)\s+(?:the\s+)?(?:performance|code|speed|efficiency\s+of\s+)?(.+)/i,
      system: "agent",
      action: "optimize",
      extract: (m) => ({
        target: m[1]?.trim(),
        type: "optimizer",
      }),
      priority: 86,
      examples: [
        "optimize the database queries",
        "improve performance of render loop",
        "enhance the search algorithm",
      ],
    });

    // BATCH patterns
    this.registerPattern({
      name: "batch_refactor",
      regex: /(?:batch\s+)?(?:refactor|migrate|transform)\s+(.+)/i,
      system: "batch",
      action: "refactor",
      extract: (m) => ({
        target: m[1]?.trim(),
        operation: "refactor",
      }),
      priority: 80,
      examples: ["batch refactor all components", "migrate React to Vue"],
    });

    this.registerPattern({
      name: "batch_test",
      regex: /(?:batch\s+)?(?:test|verify|check)\s+(.+)/i,
      system: "batch",
      action: "test",
      extract: (m) => ({
        target: m[1]?.trim(),
        operation: "test",
      }),
      priority: 79,
      examples: ["batch test all API endpoints", "verify all components"],
    });

    this.registerPattern({
      name: "batch_format",
      regex: /(?:batch\s+)?(?:format|lint|prettify|style)\s+(.+)/i,
      system: "batch",
      action: "format",
      extract: (m) => ({
        target: m[1]?.trim(),
        operation: "format",
      }),
      priority: 78,
      examples: ["batch format all files", "lint the codebase"],
    });

    this.registerPattern({
      name: "batch_update",
      regex: /(?:batch\s+)?(?:update|upgrade|bump)\s+(.+)/i,
      system: "batch",
      action: "update",
      extract: (m) => ({
        target: m[1]?.trim() || "dependencies",
        operation: "update",
      }),
      priority: 77,
      examples: ["batch update dependencies", "upgrade all packages"],
    });

    // SPARC patterns
    this.registerPattern({
      name: "sparc_build",
      regex: /(?:use\s+)?sparc\s+(?:to\s+)?(?:build|create|implement|develop)\s+(.+)/i,
      system: "sparc",
      action: "execute",
      extract: (m) => ({
        specification: m[1]?.trim(),
      }),
      priority: 70,
      examples: [
        "use sparc to build auth system",
        "sparc create payment gateway",
        "implement API with sparc",
      ],
    });

    this.registerPattern({
      name: "sparc_spec",
      regex: /(?:create|write|generate)\s+(?:a\s+)?sparc\s+spec(?:ification)?\s+(?:for\s+)?(.+)/i,
      system: "sparc",
      action: "spec",
      extract: (m) => ({
        feature: m[1]?.trim(),
      }),
      priority: 69,
      examples: [
        "create a sparc spec for user auth",
        "write sparc specification for API endpoints",
      ],
    });

    this.registerPattern({
      name: "sparc_architect",
      regex: /(?:design|architect)\s+(?:the\s+)?(?:system\s+)?(?:architecture|structure)\s+(?:for\s+)?(.+)/i,
      system: "sparc",
      action: "architect",
      extract: (m) => ({
        system: m[1]?.trim(),
      }),
      priority: 68,
      examples: ["design the system architecture", "architect the database layer"],
    });

    // SCENARIO patterns
    this.registerPattern({
      name: "scenario_run",
      regex: /(?:run|execute|play)\s+(?:the\s+)?scenario\s+(?:called\s+)?['"]?(.+?)['"]?(?:\s+with\s+(.+))?/i,
      system: "scenario",
      action: "run",
      extract: (m) => ({
        name: m[1]?.trim(),
        parameters: m[2]?.trim(),
      }),
      priority: 60,
      examples: [
        'run scenario "load test"',
        "execute scenario called auth-flow",
        "play scenario with 100 users",
      ],
    });

    this.registerPattern({
      name: "scenario_simulate",
      regex: /(?:simulate|model|emulate)\s+(?:a\s+)?(?:scenario\s+)?(?:where\s+)?(.+)/i,
      system: "scenario",
      action: "simulate",
      extract: (m) => ({
        conditions: m[1]?.trim(),
      }),
      priority: 59,
      examples: ["simulate a high-load scenario", "model failure conditions"],
    });

    // TOOL patterns - Use more specific matching
    this.registerPattern({
      name: "tool_grep_quoted",
      regex: /(?:search|find|grep|look\s+for)\s+(?:for\s+)?['"]([^'"]+)['"](?:\s+in\s+(.+))?/i,
      system: "tool",
      action: "grep",
      extract: (m) => ({
        pattern: m[1]?.trim(),
        path: m[2]?.trim() || ".",
      }),
      priority: 52,
      examples: ['search for "TODO: fix" in src/', 'find "console.log" in *.js'],
    });

    this.registerPattern({
      name: "tool_grep",
      regex: /(?:search|find|grep)\s+(?:for\s+)?(\S+)(?:\s+in\s+(.+))?/i,
      system: "tool",
      action: "grep",
      extract: (m) => ({
        pattern: m[1]?.trim(),
        path: m[2]?.trim() || ".",
      }),
      priority: 51,
      examples: ["search for TODO in src/", "find console.log", "grep imports"],
    });

    this.registerPattern({
      name: "tool_file",
      regex: /(?:read|show|view|open|display)\s+(?:the\s+)?(?:file\s+)?(.+)/i,
      system: "tool",
      action: "readFile",
      extract: (m) => ({
        path: m[1]?.trim(),
      }),
      priority: 49,
      examples: ["read package.json", "show me the config", "view src/index.ts"],
    });

    this.registerPattern({
      name: "tool_write",
      regex: /(?:write|save|create)\s+(?:a\s+)?(?:new\s+)?file\s+(?:called\s+)?(.+?)(?:\s+with\s+content|\s+containing)?\s*(.*)/i,
      system: "tool",
      action: "writeFile",
      extract: (m) => ({
        path: m[1]?.trim(),
        content: m[2]?.trim() || undefined,
      }),
      priority: 48,
      examples: ["write a file called config.json with content", "create file test.ts"],
    });

    this.registerPattern({
      name: "tool_edit",
      regex: /(?:edit|modify|update|change)\s+(?:the\s+)?(?:file\s+)?(.+?)(?:\s+to\s+|\s+by\s+)(.+)/i,
      system: "tool",
      action: "editFile",
      extract: (m) => ({
        path: m[1]?.trim(),
        changes: m[2]?.trim(),
      }),
      priority: 47,
      examples: ["edit the file config.json to add port", "modify src/index.ts by removing logs"],
    });

    this.registerPattern({
      name: "tool_glob",
      regex: /(?:find|list|glob|get)\s+(?:all\s+)?(?:files?\s+)?(?:matching|like|with\s+pattern)?\s+(.+)/i,
      system: "tool",
      action: "glob",
      extract: (m) => ({
        pattern: m[1]?.trim(),
      }),
      priority: 46,
      examples: ["find all files matching *.ts", "list files with pattern src/**/*.js"],
    });

    this.registerPattern({
      name: "tool_exec",
      regex: /(?:run|execute|exec|call)\s+(?:the\s+)?(?:command\s+)?['"]([^'"]+)['"](?:\s+in\s+(.+))?/i,
      system: "tool",
      action: "execute",
      extract: (m) => ({
        command: m[1]?.trim(),
        cwd: m[2]?.trim(),
      }),
      priority: 45,
      examples: ['run command "npm test"', "execute 'ls -la' in src/"],
    });

    // Fallback - chat with LLM (lowest priority)
    this.registerPattern({
      name: "chat_default",
      regex: /.*/,
      system: "chat",
      action: "complete",
      extract: () => ({}),
      priority: 0,
      examples: ["any general question"],
    });
  }

  /**
   * Register a custom pattern
   */
  registerPattern(pattern: IntentPattern): void {
    this.patterns.push(pattern);
    this.patterns.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Unregister a pattern by name
   */
  unregisterPattern(name: string): boolean {
    const index = this.patterns.findIndex((p) => p.name === name);
    if (index >= 0) {
      this.patterns.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * List all registered patterns
   */
  listPatterns(): IntentPattern[] {
    return [...this.patterns];
  }

  /**
   * Parse input and return the best matching intent
   */
  parse(input: string): Intent {
    const normalized = input.trim().toLowerCase();

    for (const pattern of this.patterns) {
      const match = normalized.match(pattern.regex);
      if (match) {
        const confidence = this.calculateConfidence(input, pattern, match);
        if (confidence >= this.confidenceThreshold) {
          return {
            system: pattern.system,
            action: pattern.action,
            confidence,
            entities: pattern.extract(match),
            raw: input,
          };
        }
      }
    }

    // Should never reach here due to catch-all, but just in case
    return {
      system: "chat",
      action: "complete",
      confidence: 1,
      entities: {},
      raw: input,
    };
  }

  /**
   * Parse input and return intent with alternative interpretations
   */
  parseWithAlternatives(input: string): Intent {
    const normalized = input.trim().toLowerCase();
    const matches: Array<{
      pattern: IntentPattern;
      match: RegExpMatchArray;
      confidence: number;
    }> = [];

    for (const pattern of this.patterns) {
      const match = normalized.match(pattern.regex);
      if (match) {
        const confidence = this.calculateConfidence(input, pattern, match);
        if (confidence >= this.confidenceThreshold) {
          matches.push({ pattern, match, confidence });
        }
      }
    }

    // Sort by confidence descending
    matches.sort((a, b) => b.confidence - a.confidence);

    const top = matches[0];
    if (!top) {
      return { system: "chat", action: "complete", confidence: 1, entities: {}, raw: input };
    }

    return {
      system: top.pattern.system,
      action: top.pattern.action,
      confidence: top.confidence,
      entities: top.pattern.extract(top.match),
      raw: input,
      alternatives: matches.slice(1, this.maxAlternatives + 1).map((m) => ({
        system: m.pattern.system,
        action: m.pattern.action,
        confidence: m.confidence,
        entities: m.pattern.extract(m.match),
        raw: input,
      })),
    };
  }

  /**
   * Batch parse multiple inputs
   */
  parseBatch(inputs: string[]): Intent[] {
    return inputs.map((input) => this.parse(input));
  }

  /**
   * Calculate confidence score for a match
   */
  private calculateConfidence(input: string, pattern: IntentPattern, match: RegExpMatchArray): number {
    let confidence = 0.8; // Base confidence

    // Higher confidence for longer matches (more specific)
    const matchedText = match[0];
    confidence += Math.min((matchedText.length / input.length) * 0.1, 0.1);

    // Higher confidence if entity extraction succeeded
    const entities = pattern.extract(match);
    const entityCount = Object.keys(entities).length;
    if (entityCount > 0) {
      const definedEntities = Object.values(entities).filter((v) => v !== undefined).length;
      confidence += (definedEntities / entityCount) * 0.05;
    }

    // Penalize very short inputs
    if (input.length < 10) confidence -= 0.1;

    // Boost for exact match vs partial
    if (matchedText.length === input.trim().length) {
      confidence += 0.05;
    }

    // Cap at 1.0
    return Math.min(confidence, 1);
  }

  /**
   * Validate an intent against known constraints
   */
  validate(intent: Intent): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check system validity
    const validSystems: IntentSystem[] = ["swarm", "agent", "batch", "sparc", "scenario", "chat", "tool"];
    if (!validSystems.includes(intent.system)) {
      errors.push(`Invalid system: ${intent.system}`);
    }

    // Check action presence
    if (!intent.action || intent.action.trim().length === 0) {
      errors.push("Action is required");
    }

    // Check confidence range
    if (intent.confidence < 0 || intent.confidence > 1) {
      errors.push(`Confidence must be between 0 and 1, got ${intent.confidence}`);
    }

    // Check confidence meets threshold
    if (intent.confidence < this.confidenceThreshold) {
      errors.push(`Confidence ${intent.confidence} below threshold ${this.confidenceThreshold}`);
    }

    // Validate entities based on system/action
    errors.push(...this.validateEntities(intent));

    return { valid: errors.length === 0, errors };
  }

  /**
   * Validate entities for specific intent types
   */
  private validateEntities(intent: Intent): string[] {
    const errors: string[] = [];

    switch (intent.system) {
      case "swarm":
        if (intent.action === "spawn" || intent.action === "distribute") {
          const agents = intent.entities.agents;
          if (agents !== undefined && (typeof agents !== "number" || agents < 1 || agents > 100)) {
            errors.push(`Invalid agents count: ${agents}. Must be between 1 and 100`);
          }
        }
        if (intent.action === "research" && !intent.entities.topic) {
          errors.push("Research action requires a topic");
        }
        break;

      case "agent":
        if (intent.action === "fix" && !intent.entities.target) {
          errors.push("Fix action requires a target");
        }
        break;

      case "tool":
        if (intent.action === "readFile" && !intent.entities.path) {
          errors.push("readFile action requires a path");
        }
        if (intent.action === "grep" && !intent.entities.pattern) {
          errors.push("grep action requires a pattern");
        }
        break;
    }

    return errors;
  }

  /**
   * LLM fallback for complex queries
   * Placeholder for future LLM-based intent classification
   */
  async parseWithLLM(
    input: string,
    provider: "claude" | "openai" = this.fallbackProvider ?? "claude"
  ): Promise<Intent> {
    // This is a placeholder implementation
    // In production, this would call the respective LLM API
    // to classify complex queries that regex can't handle

    // For now, fall back to regex parsing
    console.warn(`LLM fallback requested but not implemented. Using regex fallback with provider: ${provider}`);
    return this.parseWithAlternatives(input);
  }

  /**
   * Get parser statistics
   */
  getStats(): {
    totalPatterns: number;
    systems: Record<string, number>;
    fallbackProvider: string | null;
    confidenceThreshold: number;
  } {
    const systems: Record<string, number> = {};
    for (const pattern of this.patterns) {
      systems[pattern.system] = (systems[pattern.system] || 0) + 1;
    }

    return {
      totalPatterns: this.patterns.length,
      systems,
      fallbackProvider: this.fallbackProvider,
      confidenceThreshold: this.confidenceThreshold,
    };
  }
}

/**
 * Factory function to create an IntentParser
 */
export function createIntentParser(options?: IntentParserOptions): IntentParser {
  return new IntentParser(options);
}

/**
 * Quick parse function for one-off intent parsing
 */
export function parseIntent(input: string): Intent {
  return createIntentParser().parse(input);
}

/**
 * Parse with alternatives for advanced use cases
 */
export function parseIntentWithAlternatives(input: string): Intent {
  return createIntentParser().parseWithAlternatives(input);
}
