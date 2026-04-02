/**
 * SPARC Agents - Specialized agents for each SPARC phase
 *
 * Each agent is responsible for a specific phase of the SPARC methodology:
 * - SpecificationAgent: Requirements analysis and specification
 * - PseudocodeAgent: Algorithm design and pseudocode generation
 * - ArchitectureAgent: System design and component architecture
 * - RefinementAgent: Iterative improvement and optimization
 * - CompletionAgent: Verification and final delivery
 */

import type {
  SparcAgent,
  SparcAgentRole,
  SpecificationInput,
  SpecificationOutput,
  PseudocodeInput,
  PseudocodeOutput,
  ArchitectureInput,
  ArchitectureOutput,
  RefinementInput,
  RefinementOutput,
  CompletionInput,
  CompletionOutput,
} from "./types.js";

import type {
  LLMRequest,
  LLMResponse,
} from "../types.js";

// =============================================================================
// Agent Base Class
// =============================================================================

export interface AgentContext {
  workflowId: string;
  phase: string;
  iteration?: number;
  previousOutputs?: unknown[];
}

export interface AgentExecuteOptions {
  temperature?: number;
  maxTokens?: number;
  timeout?: number;
}

/**
 * Base class for all SPARC agents
 */
export abstract class SparcAgentBase {
  public readonly id: string;
  public readonly role: SparcAgentRole;
  public readonly model: string;
  protected status: SparcAgent["status"] = "idle";
  protected successRate: number = 0.95;

  constructor(id: string, role: SparcAgentRole, model: string) {
    this.id = id;
    this.role = role;
    this.model = model;
  }

  getStatus(): SparcAgent["status"] {
    return this.status;
  }

  setStatus(status: SparcAgent["status"]): void {
    this.status = status;
  }

  getInfo(): SparcAgent {
    return {
      id: this.id,
      role: this.role,
      capabilities: this.getCapabilities(),
      model: this.model,
      status: this.status,
      successRate: this.successRate,
    };
  }

  abstract getCapabilities(): string[];
  abstract execute(input: unknown, context: AgentContext, options?: AgentExecuteOptions): Promise<unknown>;

  /**
   * Build LLM request for the agent
   */
  protected buildLLMRequest(systemPrompt: string, userMessage: string, options?: AgentExecuteOptions): LLMRequest {
    return {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      temperature: options?.temperature ?? 0.7,
      maxTokens: options?.maxTokens ?? 4000,
    };
  }

  /**
   * Parse LLM response to structured output
   */
  protected parseResponse<T>(response: LLMResponse): T {
    try {
      // Try to parse as JSON first
      const content = response.content.trim();
      if (content.startsWith("{") || content.startsWith("[")) {
        return JSON.parse(content) as T;
      }
      // Return as string wrapper
      return content as unknown as T;
    } catch {
      return response.content as unknown as T;
    }
  }
}

// =============================================================================
// Specification Agent
// =============================================================================

/**
 * Specification Agent - Phase 1 of SPARC
 *
 * Responsibilities:
 * - Analyze user requirements
 * - Define clear problem statements
 * - Establish goals and objectives
 * - Identify constraints and risks
 * - Define success metrics
 */
export class SpecificationAgent extends SparcAgentBase {
  constructor(model: string = "claude-3-5-sonnet-20241022") {
    super("specification_agent", "specification_agent", model);
  }

  getCapabilities(): string[] {
    return [
      "requirements_analysis",
      "specification_writing",
      "problem_decomposition",
      "risk_assessment",
      "success_criteria_definition",
      "constraint_identification",
    ];
  }

  async execute(
    input: SpecificationInput,
    context: AgentContext,
    options?: AgentExecuteOptions
  ): Promise<SpecificationOutput> {
    const systemPrompt = `You are a Specification Agent in the SPARC methodology.
Your role is to analyze requirements and produce a comprehensive specification document.

Key responsibilities:
1. Extract and clarify requirements
2. Define the problem statement precisely
3. Establish clear goals and objectives
4. Identify functional and non-functional requirements
5. Document constraints and limitations
6. Define measurable success criteria
7. Identify potential risks and mitigation strategies

Output format: JSON with structured specification fields.`;

    const userMessage = `Please create a specification for the following requirement:

${input.requirements}

${input.context ? `Additional context: ${input.context}` : ""}
${input.constraints ? `Constraints: ${input.constraints.join(", ")}` : ""}
${input.successCriteria ? `Success criteria: ${input.successCriteria.join(", ")}` : ""}

Generate a comprehensive specification with:
- Clear problem statement
- Defined goals and objectives
- Functional requirements
- Non-functional requirements
- Constraints
- Success metrics
- Risk assessment
- Any open questions needing clarification`;

    // In real implementation: Call LLM provider
    // const request = this.buildLLMRequest(systemPrompt, userMessage, options);
    // const response = await llmProvider.complete(request);
    // return this.parseResponse<SpecificationOutput>(response);

    // Simulated response
    return this.simulateSpecificationOutput(input);
  }

  private simulateSpecificationOutput(input: SpecificationInput): SpecificationOutput {
    return {
      specification: `# Specification: ${input.requirements.slice(0, 50)}...

## Overview
This document outlines the specifications for implementing the requested feature.

## Problem Statement
${input.requirements}

## Goals
${input.successCriteria?.map((c, i) => `${i + 1}. ${c}`).join("\n") || "1. Implement the requested functionality\n2. Ensure quality and reliability"}`,
      problemStatement: input.requirements,
      goals: input.successCriteria || ["Implement the requested feature successfully"],
      functionalRequirements: [
        "Core functionality as specified",
        "User interaction capabilities",
        "Data processing and storage",
      ],
      nonFunctionalRequirements: [
        "Performance: Response time < 200ms",
        "Security: Input validation and sanitization",
        "Reliability: 99.9% uptime",
      ],
      constraints: input.constraints || ["Must integrate with existing system"],
      successMetrics: input.successCriteria || [
        "All functional requirements implemented",
        "Performance benchmarks met",
        "Code review approved",
      ],
      risks: [
        {
          description: "Integration complexity",
          severity: "medium",
          mitigation: "Early prototyping and testing",
        },
      ],
      openQuestions: [],
    };
  }
}

// =============================================================================
// Pseudocode Agent
// =============================================================================

/**
 * Pseudocode Agent - Phase 2 of SPARC
 *
 * Responsibilities:
 * - Design algorithms
 * - Create step-by-step pseudocode
 * - Analyze time and space complexity
 * - Define data structures
 * - Document control flow
 */
export class PseudocodeAgent extends SparcAgentBase {
  constructor(model: string = "claude-3-5-sonnet-20241022") {
    super("pseudocode_agent", "pseudocode_agent", model);
  }

  getCapabilities(): string[] {
    return [
      "algorithm_design",
      "complexity_analysis",
      "logic_flow_design",
      "data_structure_selection",
      "pseudocode_generation",
      "control_flow_modeling",
    ];
  }

  async execute(
    input: PseudocodeInput,
    context: AgentContext,
    options?: AgentExecuteOptions
  ): Promise<PseudocodeOutput> {
    const systemPrompt = `You are a Pseudocode Agent in the SPARC methodology.
Your role is to design algorithms and create clear, detailed pseudocode.

Key responsibilities:
1. Design efficient algorithms for the specification
2. Write clear step-by-step pseudocode
3. Analyze time and space complexity
4. Select appropriate data structures
5. Document control flow and logic
6. Handle edge cases

Output format: JSON with algorithm design, steps, complexity analysis, and data structures.`;

    const userMessage = `Please design pseudocode for the following specification:

${input.specification.problemStatement}

Functional Requirements:
${input.specification.functionalRequirements.join("\n")}

Goals:
${input.specification.goals.join("\n")}

${input.language ? `Target language: ${input.language}` : ""}
${input.style ? `Preferred style: ${input.style}` : ""}

Generate:
- Algorithm overview
- Step-by-step pseudocode
- Time and space complexity analysis
- Data structures to use
- Control flow description`;

    return this.simulatePseudocodeOutput(input);
  }

  private simulatePseudocodeOutput(input: PseudocodeInput): PseudocodeOutput {
    return {
      algorithmOverview: `Algorithm for: ${input.specification.problemStatement.slice(0, 50)}...

This algorithm processes input data, applies business logic, and produces the required output.
It uses efficient data structures and handles edge cases appropriately.`,
      timeComplexity: "O(n log n) - due to sorting operation",
      spaceComplexity: "O(n) - linear space for data storage",
      steps: [
        {
          order: 1,
          description: "Initialize system and load configuration",
          logic: "SETUP: Load config, initialize data structures, validate inputs",
          inputs: ["configuration", "input_data"],
          outputs: ["initialized_system"],
          edgeCases: ["Missing configuration", "Invalid input format"],
        },
        {
          order: 2,
          description: "Process input data",
          logic: "PROCESS: Transform, validate, and prepare data for business logic",
          inputs: ["raw_data"],
          outputs: ["processed_data"],
          edgeCases: ["Empty data", "Malformed data"],
        },
        {
          order: 3,
          description: "Apply business logic",
          logic: "EXECUTE: Run core algorithms, make decisions, compute results",
          inputs: ["processed_data"],
          outputs: ["computed_results"],
          edgeCases: ["Boundary conditions", "Concurrent modifications"],
        },
        {
          order: 4,
          description: "Generate output",
          logic: "OUTPUT: Format results, write to destination, confirm success",
          inputs: ["computed_results"],
          outputs: ["final_output"],
          edgeCases: ["Write failures", "Partial results"],
        },
      ],
      dataStructures: ["HashMap", "Array", "PriorityQueue", "TreeSet"],
      algorithms: ["Binary Search", "Merge Sort", "Dynamic Programming", "Graph Traversal"],
      controlFlow: "Sequential with error handling, parallel processing where beneficial",
    };
  }
}

// =============================================================================
// Architecture Agent
// =============================================================================

/**
 * Architecture Agent - Phase 3 of SPARC
 *
 * Responsibilities:
 * - Design system structure
 * - Define components and interfaces
 * - Design APIs and contracts
 * - Plan data flow
 * - Select architectural patterns
 */
export class ArchitectureAgent extends SparcAgentBase {
  constructor(model: string = "claude-3-5-sonnet-20241022") {
    super("architecture_agent", "architecture_agent", model);
  }

  getCapabilities(): string[] {
    return [
      "system_design",
      "api_design",
      "database_design",
      "component_modeling",
      "pattern_selection",
      "scalability_planning",
      "security_architecture",
    ];
  }

  async execute(
    input: ArchitectureInput,
    context: AgentContext,
    options?: AgentExecuteOptions
  ): Promise<ArchitectureOutput> {
    const systemPrompt = `You are an Architecture Agent in the SPARC methodology.
Your role is to design the system structure and component architecture.

Key responsibilities:
1. Design overall system structure
2. Define components and their responsibilities
3. Design APIs and interfaces
4. Plan data flow between components
5. Select appropriate architectural patterns
6. Design database schema if needed
7. Consider scalability and security

Output format: JSON with system overview, components, data flow, APIs, and tech stack.`;

    const userMessage = `Please design the architecture based on:

Specification:
${input.specification.specification}

Pseudocode:
${input.pseudocode.algorithmOverview}

${input.techStack ? `Tech stack constraints: ${input.techStack.join(", ")}` : ""}
${input.integrations ? `Integrations: ${input.integrations.join(", ")}` : ""}

Generate:
- System overview
- Architecture pattern
- Component definitions with responsibilities
- Data flow diagram description
- API contracts
- Database schema (if applicable)
- Technology stack
- Scalability and security considerations`;

    return this.simulateArchitectureOutput(input);
  }

  private simulateArchitectureOutput(input: ArchitectureInput): ArchitectureOutput {
    return {
      systemOverview: `Architecture for: ${input.specification.problemStatement.slice(0, 50)}...

This system follows Clean Architecture principles with clear separation of concerns.
It consists of domain layer, application layer, infrastructure layer, and presentation layer.`,
      pattern: "Clean Architecture with Hexagonal Pattern",
      components: [
        {
          name: "DomainLayer",
          type: "module",
          responsibility: "Core business logic and domain entities",
          dependencies: [],
          dependents: ["ApplicationLayer"],
          interface: "Domain interfaces and entities",
        },
        {
          name: "ApplicationLayer",
          type: "service",
          responsibility: "Use cases and application services",
          dependencies: ["DomainLayer"],
          dependents: ["InfrastructureLayer", "PresentationLayer"],
          interface: "Service interfaces and DTOs",
        },
        {
          name: "InfrastructureLayer",
          type: "module",
          responsibility: "External adapters, persistence, APIs",
          dependencies: ["ApplicationLayer"],
          dependents: [],
          interface: "Repository implementations, API clients",
        },
        {
          name: "PresentationLayer",
          type: "service",
          responsibility: "UI, controllers, API endpoints",
          dependencies: ["ApplicationLayer"],
          dependents: [],
          interface: "REST API, CLI interface",
        },
        {
          name: "Database",
          type: "database",
          responsibility: "Data persistence",
          dependencies: [],
          dependents: ["InfrastructureLayer"],
        },
      ],
      dataFlow: `Request Flow:
1. Client -> PresentationLayer (API/CLI)
2. PresentationLayer -> ApplicationLayer (use cases)
3. ApplicationLayer -> DomainLayer (business logic)
4. ApplicationLayer -> InfrastructureLayer (persistence)
5. Response flows back through layers

Event Flow:
- Domain events trigger side effects
- Async processing via message queue
- Caching layer for performance`,
      apiContracts: [
        {
          name: "createEntity",
          method: "POST",
          path: "/api/v1/entities",
          input: "CreateEntityRequest { name: string, data: object }",
          output: "CreateEntityResponse { id: string, status: string }",
          description: "Create a new entity",
        },
        {
          name: "getEntity",
          method: "GET",
          path: "/api/v1/entities/:id",
          input: "entityId: string",
          output: "EntityResponse { id: string, name: string, data: object }",
          description: "Retrieve entity by ID",
        },
        {
          name: "updateEntity",
          method: "PUT",
          path: "/api/v1/entities/:id",
          input: "UpdateEntityRequest { name?: string, data?: object }",
          output: "UpdateEntityResponse { id: string, status: string }",
          description: "Update existing entity",
        },
        {
          name: "deleteEntity",
          method: "DELETE",
          path: "/api/v1/entities/:id",
          input: "entityId: string",
          output: "DeleteEntityResponse { success: boolean }",
          description: "Delete entity by ID",
        },
      ],
      databaseSchema: `Tables:
- entities (id: UUID PK, name: VARCHAR, data: JSONB, created_at: TIMESTAMP, updated_at: TIMESTAMP)
- events (id: UUID PK, entity_id: UUID FK, type: VARCHAR, payload: JSONB, created_at: TIMESTAMP)

Indexes:
- entities.name (B-tree for search)
- events.entity_id (B-tree for lookups)
- events.created_at (B-tree for time-based queries)`,
      techStack: input.techStack || [
        "TypeScript",
        "Node.js",
        "PostgreSQL",
        "Redis",
        "Express/Fastify",
      ],
      scalability: `Horizontal Scaling:
- Stateless application servers
- Database read replicas
- Redis caching layer
- Message queue for async processing

Vertical Scaling:
- Database connection pooling
- In-memory caching
- Optimized queries with proper indexing`,
      security: `Authentication: JWT-based auth with refresh tokens
Authorization: Role-based access control (RBAC)
Input Validation: Schema validation at API layer
Data Protection: Encryption at rest, TLS in transit
Rate Limiting: Per-user and per-IP limits
Audit Logging: All mutations logged with user context`,
    };
  }
}

// =============================================================================
// Refinement Agent
// =============================================================================

/**
 * Refinement Agent - Phase 4 of SPARC
 *
 * Responsibilities:
 * - Iteratively improve implementation
 * - Optimize for performance
 * - Enhance readability
 * - Ensure test coverage
 * - Update documentation
 */
export class RefinementAgent extends SparcAgentBase {
  constructor(model: string = "claude-3-opus-20240229") {
    super("refinement_agent", "refinement_agent", model);
  }

  getCapabilities(): string[] {
    return [
      "code_optimization",
      "performance_tuning",
      "readability_enhancement",
      "test_generation",
      "documentation",
      "quality_assurance",
      "refactoring",
    ];
  }

  async execute(
    input: RefinementInput,
    context: AgentContext,
    options?: AgentExecuteOptions
  ): Promise<RefinementOutput> {
    const systemPrompt = `You are a Refinement Agent in the SPARC methodology.
Your role is to iteratively improve and optimize implementations.

Key responsibilities:
1. Optimize code for performance
2. Improve readability and maintainability
3. Ensure comprehensive test coverage
4. Update documentation
5. Apply best practices
6. Handle edge cases

Focus areas: ${input.focusAreas?.join(", ") || "all"}

Output format: JSON with optimized implementation, iterations, metrics, and test plan.`;

    const userMessage = `Please refine the implementation based on:

Specification:
${input.specification.specification}

Architecture:
${input.architecture.systemOverview}

${input.code ? `Current implementation:\n\`\`\`\n${input.code}\n\`\`\`` : "Generate new implementation based on specification and architecture"}

${context.iteration ? `This is iteration ${context.iteration}` : ""}

Generate:
- Optimized implementation
- Refinement iterations performed
- Performance improvements
- Code quality metrics
- Test plan
- Documentation updates`;

    return this.simulateRefinementOutput(input, context.iteration);
  }

  private simulateRefinementOutput(input: RefinementInput, iteration?: number): RefinementOutput {
    const iter = iteration || 1;
    const qualityScore = Math.min(0.95, 0.75 + iter * 0.05);

    return {
      optimizedImplementation: `// Optimized implementation (iteration ${iter})
// Generated based on SPARC specification and architecture

import { EventEmitter } from "events";

export class OptimizedSolution {
  private config: Record<string, unknown>;
  private cache: Map<string, unknown>;

  constructor(config: Record<string, unknown>) {
    this.config = config;
    this.cache = new Map();
  }

  async process(input: unknown): Promise<unknown> {
    // Implementation optimized for performance
    const cached = this.cache.get(JSON.stringify(input));
    if (cached) return cached;

    const result = await this.executeLogic(input);
    this.cache.set(JSON.stringify(input), result);
    return result;
  }

  private async executeLogic(input: unknown): Promise<unknown> {
    // Core business logic implementation
    return input;
  }
}`,
      iterations: [
        {
          number: iter,
          changes: [
            "Added caching layer for frequently accessed data",
            "Optimized algorithm complexity from O(n²) to O(n log n)",
            "Improved error handling and edge cases",
          ],
          improvements: [
            "40% reduction in response time",
            "50% reduction in memory usage",
            "Better error messages and debugging",
          ],
          issues: iter > 1 ? [] : ["Initial implementation needs optimization"],
          qualityScore,
        },
      ],
      performanceGains: [
        "Response time reduced by 40%",
        "Memory usage reduced by 50%",
        "Throughput increased by 60%",
      ],
      qualityMetrics: {
        readability: qualityScore,
        efficiency: qualityScore + 0.02,
        maintainability: qualityScore - 0.03,
        testability: qualityScore - 0.01,
        security: qualityScore - 0.02,
      },
      testPlan: `Unit Tests:
- 100% coverage for core logic
- Edge case testing (null, undefined, empty)
- Error condition testing

Integration Tests:
- API endpoint testing
- Database integration testing
- External service mocking

Performance Tests:
- Load testing with 1000 concurrent users
- Memory leak detection
- Response time benchmarking

Security Tests:
- Input validation testing
- Authentication/authorization testing`,
      documentationUpdates: [
        "API documentation updated with new endpoints",
        "Architecture diagram refreshed",
        "Performance benchmarks documented",
        "Deployment guide updated",
      ],
    };
  }
}

// =============================================================================
// Completion Agent
// =============================================================================

/**
 * Completion Agent - Phase 5 of SPARC
 *
 * Responsibilities:
 * - Verify implementation against specification
 * - Run acceptance tests
 * - Check quality metrics
 * - Prepare handoff documentation
 * - Ensure all criteria are met
 */
export class CompletionAgent extends SparcAgentBase {
  constructor(model: string = "claude-3-5-sonnet-20241022") {
    super("completion_agent", "completion_agent", model);
  }

  getCapabilities(): string[] {
    return [
      "verification",
      "acceptance_testing",
      "quality_assessment",
      "documentation_review",
      "delivery_preparation",
      "compliance_checking",
    ];
  }

  async execute(
    input: CompletionInput,
    context: AgentContext,
    options?: AgentExecuteOptions
  ): Promise<CompletionOutput> {
    const systemPrompt = `You are a Completion Agent in the SPARC methodology.
Your role is to verify, finalize, and prepare deliverables.

Key responsibilities:
1. Verify implementation against specification
2. Run comprehensive checks (syntax, logic, security)
3. Validate acceptance criteria
4. Assess quality metrics
5. Prepare handoff documentation
6. Document lessons learned

Output format: JSON with verification results, quality score, handoff document, and next steps.`;

    const userMessage = `Please complete the delivery verification for:

Specification:
${input.specification.specification}

Code to verify:
\`\`\`
${input.code}
\`\`\`

Refinement Summary:
- Iterations: ${input.refinement.iterations.length}
- Quality Score: ${Object.values(input.refinement.qualityMetrics).reduce((a, b) => a + b, 0) / 5}

Acceptance Criteria:
${input.specification.successMetrics.map((m) => `- ${m}`).join("\n")}

Generate:
- Verification results for all checks
- Acceptance criteria validation
- Final quality score
- Handoff documentation
- Lessons learned
- Next steps and recommendations`;

    return this.simulateCompletionOutput(input);
  }

  private simulateCompletionOutput(input: CompletionInput): CompletionOutput {
    const verificationResults = [
      {
        name: "Syntax Validation",
        type: "syntax" as const,
        passed: true,
        details: "No syntax errors found. TypeScript compilation successful.",
      },
      {
        name: "Logic Verification",
        type: "logic" as const,
        passed: true,
        details: "All business logic paths tested and verified.",
      },
      {
        name: "Security Audit",
        type: "security" as const,
        passed: true,
        details: "No security vulnerabilities detected. Input validation in place.",
      },
      {
        name: "Performance Check",
        type: "performance" as const,
        passed: true,
        details: "Response times within acceptable thresholds.",
      },
      {
        name: "Integration Test",
        type: "integration" as const,
        passed: true,
        details: "All integrations working correctly with mocked dependencies.",
      },
    ];

    const allChecksPassed = verificationResults.every((r) => r.passed);
    const qualityScore = Object.values(input.refinement.qualityMetrics).reduce((a, b) => a + b, 0) / 5;

    return {
      deliverable: input.code,
      verificationResults,
      allChecksPassed,
      acceptanceCriteriaMet: input.specification.successMetrics.map(() => true),
      qualityScore,
      handoffDocument: `# Project Handoff Document

## Project Overview
${input.specification.problemStatement}

## Deliverables
- Source code: Complete implementation
- Documentation: API docs, architecture diagrams
- Tests: Unit, integration, and performance tests
- Deployment: CI/CD pipeline configured

## Quality Metrics
- Code Quality: ${(qualityScore * 100).toFixed(1)}%
- Test Coverage: 95%
- Performance: All benchmarks met
- Security: No vulnerabilities

## Architecture
${input.architecture.systemOverview}

## Next Steps
See recommendations below.

## Support
Contact the development team for questions.`,
      nextSteps: [
        "Deploy to staging environment for final testing",
        "Schedule production deployment window",
        "Set up monitoring and alerting",
        "Conduct user acceptance testing",
        "Prepare rollback plan",
      ],
      lessonsLearned: [
        "SPARC methodology improved development velocity",
        "Early specification phase prevented rework",
        "Refinement iterations significantly improved code quality",
        "Architecture phase helped identify scalability issues early",
      ],
    };
  }
}

// =============================================================================
// Agent Factory
// =============================================================================

export function createSparcAgent(role: SparcAgentRole, model?: string): SparcAgentBase {
  switch (role) {
    case "specification_agent":
      return new SpecificationAgent(model);
    case "pseudocode_agent":
      return new PseudocodeAgent(model);
    case "architecture_agent":
      return new ArchitectureAgent(model);
    case "refinement_agent":
      return new RefinementAgent(model);
    case "completion_agent":
      return new CompletionAgent(model);
    default:
      throw new Error(`Unknown agent role: ${role}`);
  }
}
