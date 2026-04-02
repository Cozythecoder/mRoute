/**
 * SPARC Types - Core type definitions for SPARC methodology
 *
 * SPARC: Specification, Pseudocode, Architecture, Refinement, Completion
 * A structured development methodology with multi-agent orchestration
 */

// =============================================================================
// SPARC Phase Types
// =============================================================================

/** The 5 SPARC phases */
export type SparcPhase =
  | "specification"
  | "pseudocode"
  | "architecture"
  | "refinement"
  | "completion";

/** Phase status */
export type PhaseStatus =
  | "pending"
  | "in_progress"
  | "reviewing"
  | "approved"
  | "rejected"
  | "completed";

/** Agent roles in SPARC methodology */
export type SparcAgentRole =
  | "specification_agent"
  | "pseudocode_agent"
  | "architecture_agent"
  | "refinement_agent"
  | "completion_agent"
  | "reviewer"
  | "coordinator";

// =============================================================================
// Specification Phase
// =============================================================================

export interface SpecificationInput {
  /** User requirements or feature request */
  requirements: string;
  /** Additional context */
  context?: string;
  /** Constraints and limitations */
  constraints?: string[];
  /** Success criteria */
  successCriteria?: string[];
}

export interface SpecificationOutput {
  /** Detailed specification document */
  specification: string;
  /** Clear problem statement */
  problemStatement: string;
  /** Defined goals and objectives */
  goals: string[];
  /** Functional requirements */
  functionalRequirements: string[];
  /** Non-functional requirements */
  nonFunctionalRequirements: string[];
  /** Constraints identified */
  constraints: string[];
  /** Success metrics */
  successMetrics: string[];
  /** Risks identified */
  risks: Array<{
    description: string;
    severity: "low" | "medium" | "high";
    mitigation?: string;
  }>;
  /** Questions that need clarification */
  openQuestions: string[];
}

// =============================================================================
// Pseudocode Phase
// =============================================================================

export interface PseudocodeInput {
  /** Specification from previous phase */
  specification: SpecificationOutput;
  /** Programming language preference */
  language?: string;
  /** Style preference (functional, OOP, procedural) */
  style?: string;
}

export interface PseudocodeStep {
  /** Step number */
  order: number;
  /** Description of the step */
  description: string;
  /** Algorithmic logic in plain language */
  logic: string;
  /** Expected inputs */
  inputs?: string[];
  /** Expected outputs */
  outputs?: string[];
  /** Edge cases handled */
  edgeCases?: string[];
}

export interface PseudocodeOutput {
  /** High-level algorithm description */
  algorithmOverview: string;
  /** Time complexity estimate */
  timeComplexity: string;
  /** Space complexity estimate */
  spaceComplexity: string;
  /** Step-by-step pseudocode */
  steps: PseudocodeStep[];
  /** Data structures used */
  dataStructures: string[];
  /** Key algorithms utilized */
  algorithms: string[];
  /** Control flow description */
  controlFlow: string;
}

// =============================================================================
// Architecture Phase
// =============================================================================

export interface ArchitectureComponent {
  /** Component name */
  name: string;
  /** Component type */
  type: "service" | "module" | "class" | "function" | "interface" | "database" | "external";
  /** Component responsibility */
  responsibility: string;
  /** Dependencies this component has */
  dependencies: string[];
  /** Components that depend on this */
  dependents: string[];
  /** Interface definition */
  interface?: string;
  /** Implementation notes */
  notes?: string;
}

export interface ArchitectureInput {
  /** Specification from phase 1 */
  specification: SpecificationOutput;
  /** Pseudocode from phase 2 */
  pseudocode: PseudocodeOutput;
  /** Tech stack constraints */
  techStack?: string[];
  /** Integration requirements */
  integrations?: string[];
}

export interface ArchitectureOutput {
  /** System overview */
  systemOverview: string;
  /** Architecture pattern used */
  pattern: string;
  /** System components */
  components: ArchitectureComponent[];
  /** Data flow description */
  dataFlow: string;
  /** API contracts */
  apiContracts: Array<{
    name: string;
    method?: string;
    path?: string;
    input: string;
    output: string;
    description: string;
  }>;
  /** Database schema (if applicable) */
  databaseSchema?: string;
  /** Technology stack */
  techStack: string[];
  /** Scalability considerations */
  scalability: string;
  /** Security considerations */
  security: string;
}

// =============================================================================
// Refinement Phase
// =============================================================================

export interface RefinementIteration {
  /** Iteration number */
  number: number;
  /** Changes made */
  changes: string[];
  /** Improvements achieved */
  improvements: string[];
  /** Issues identified */
  issues: string[];
  /** Quality score (0-1) */
  qualityScore: number;
}

export interface RefinementInput {
  /** All previous outputs */
  specification: SpecificationOutput;
  pseudocode: PseudocodeOutput;
  architecture: ArchitectureOutput;
  /** Code to refine (if available) */
  code?: string;
  /** Specific focus areas */
  focusAreas?: ("performance" | "readability" | "security" | "maintainability" | "testing")[];
}

export interface RefinementOutput {
  /** Optimized implementation */
  optimizedImplementation: string;
  /** Refinement iterations performed */
  iterations: RefinementIteration[];
  /** Performance improvements */
  performanceGains: string[];
  /** Code quality metrics */
  qualityMetrics: {
    readability: number;
    efficiency: number;
    maintainability: number;
    testability: number;
    security: number;
  };
  /** Test coverage plan */
  testPlan: string;
  /** Documentation updates */
  documentationUpdates: string[];
}

// =============================================================================
// Completion Phase
// =============================================================================

export interface VerificationCheck {
  /** Check name */
  name: string;
  /** Check type */
  type: "syntax" | "logic" | "security" | "performance" | "integration";
  /** Whether the check passed */
  passed: boolean;
  /** Details */
  details: string;
  /** Severity if failed */
  severity?: "warning" | "error";
}

export interface CompletionInput {
  /** All previous phase outputs */
  specification: SpecificationOutput;
  pseudocode: PseudocodeOutput;
  architecture: ArchitectureOutput;
  refinement: RefinementOutput;
  /** Final implementation code */
  code: string;
}

export interface CompletionOutput {
  /** Final deliverable */
  deliverable: string;
  /** Verification results */
  verificationResults: VerificationCheck[];
  /** All checks passed */
  allChecksPassed: boolean;
  /** Acceptance criteria met */
  acceptanceCriteriaMet: boolean[];
  /** Final quality score (0-1) */
  qualityScore: number;
  /** Handoff documentation */
  handoffDocument: string;
  /** Next steps or recommendations */
  nextSteps: string[];
  /** Lessons learned */
  lessonsLearned: string[];
}

// =============================================================================
// SPARC Orchestration Types
// =============================================================================

export interface SparcPhaseResult<T = unknown> {
  /** Phase identifier */
  phase: SparcPhase;
  /** Phase status */
  status: PhaseStatus;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime?: Date;
  /** Phase output data */
  output?: T;
  /** Review feedback */
  reviewFeedback?: string;
  /** Errors encountered */
  errors: string[];
  /** Agent that executed the phase */
  executedBy?: string;
  /** Iteration count for refinement phases */
  iterationCount?: number;
}

export interface SparcAgent {
  /** Unique agent ID */
  id: string;
  /** Agent role */
  role: SparcAgentRole;
  /** Agent capabilities */
  capabilities: string[];
  /** LLM provider/model used */
  model: string;
  /** Current status */
  status: "idle" | "busy" | "offline";
  /** Success rate (0-1) */
  successRate: number;
}

export interface SparcOrchestratorConfig {
  /** Enable parallel phase execution where possible */
  enableParallelism: boolean;
  /** Maximum refinement iterations */
  maxRefinementIterations: number;
  /** Quality threshold for completion (0-1) */
  qualityThreshold: number;
  /** Enable review between phases */
  enableReviews: boolean;
  /** Auto-retry failed phases */
  autoRetry: boolean;
  /** Maximum retries per phase */
  maxRetries: number;
  /** Timeout per phase (ms) */
  phaseTimeoutMs: number;
  /** LLM provider configuration */
  providerConfig: {
    specification: string;
    pseudocode: string;
    architecture: string;
    refinement: string;
    completion: string;
  };
}

export interface SparcWorkflow {
  /** Workflow ID */
  id: string;
  /** Workflow name */
  name: string;
  /** Current phase */
  currentPhase: SparcPhase;
  /** Completed phases */
  completedPhases: SparcPhase[];
  /** Phase results */
  phaseResults: Map<SparcPhase, SparcPhaseResult>;
  /** Overall status */
  status: "pending" | "running" | "paused" | "completed" | "failed";
  /** Creation time */
  createdAt: Date;
  /** Last updated */
  updatedAt: Date;
}

export interface SparcOrchestratorEvents {
  "workflow:started": { workflowId: string; input: SpecificationInput };
  "workflow:phase:started": { workflowId: string; phase: SparcPhase };
  "workflow:phase:completed": { workflowId: string; phase: SparcPhase; result: SparcPhaseResult };
  "workflow:phase:failed": { workflowId: string; phase: SparcPhase; error: Error };
  "workflow:review:requested": { workflowId: string; phase: SparcPhase; output: unknown };
  "workflow:review:approved": { workflowId: string; phase: SparcPhase; feedback: string };
  "workflow:review:rejected": { workflowId: string; phase: SparcPhase; feedback: string };
  "workflow:completed": { workflowId: string; output: CompletionOutput };
  "workflow:failed": { workflowId: string; error: Error };
  "agent:assigned": { workflowId: string; phase: SparcPhase; agentId: string };
}

// =============================================================================
// Type Guards
// =============================================================================

export function isSparcPhase(value: unknown): value is SparcPhase {
  return (
    typeof value === "string" &&
    ["specification", "pseudocode", "architecture", "refinement", "completion"].includes(value)
  );
}

export function isSparcAgentRole(value: unknown): value is SparcAgentRole {
  return (
    typeof value === "string" &&
    [
      "specification_agent",
      "pseudocode_agent",
      "architecture_agent",
      "refinement_agent",
      "completion_agent",
      "reviewer",
      "coordinator",
    ].includes(value)
  );
}
