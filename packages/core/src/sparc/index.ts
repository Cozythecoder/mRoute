/**
 * SPARC Methodology Implementation
 *
 * SPARC: Specification, Pseudocode, Architecture, Refinement, Completion
 * A comprehensive development methodology with multi-agent orchestration
 *
 * @module packages/core/sparc
 */

// =============================================================================
// Types
// =============================================================================

export type {
  // Phase types
  SparcPhase,
  PhaseStatus,
  SparcAgentRole,

  // Specification
  SpecificationInput,
  SpecificationOutput,

  // Pseudocode
  PseudocodeInput,
  PseudocodeOutput,
  PseudocodeStep,

  // Architecture
  ArchitectureInput,
  ArchitectureOutput,
  ArchitectureComponent,

  // Refinement
  RefinementInput,
  RefinementOutput,
  RefinementIteration,

  // Completion
  CompletionInput,
  CompletionOutput,
  VerificationCheck,

  // Orchestration
  SparcAgent,
  SparcOrchestratorConfig,
  SparcWorkflow,
  SparcPhaseResult,
  SparcOrchestratorEvents,
} from "./types.js";

// Export type guards as values (functions), not types
export { isSparcPhase, isSparcAgentRole } from "./types.js";

// =============================================================================
// Orchestrator
// =============================================================================

export {
  SparcOrchestrator,
  createSparcOrchestrator,
} from "./orchestrator.js";

// =============================================================================
// Agents
// =============================================================================

export {
  SparcAgentBase,
  SpecificationAgent,
  PseudocodeAgent,
  ArchitectureAgent,
  RefinementAgent,
  CompletionAgent,
  createSparcAgent,
} from "./agents.js";

export type {
  AgentContext,
  AgentExecuteOptions,
} from "./agents.js";

// =============================================================================
// Prompts
// =============================================================================

export {
  // System prompts
  SPECIFICATION_SYSTEM_PROMPT,
  PSEUDOCODE_SYSTEM_PROMPT,
  ARCHITECTURE_SYSTEM_PROMPT,
  REFINEMENT_SYSTEM_PROMPT,
  COMPLETION_SYSTEM_PROMPT,
  REVIEW_SYSTEM_PROMPT,
  ORCHESTRATOR_SYSTEM_PROMPT,

  // User prompt builders
  buildSpecificationPrompt,
  buildPseudocodePrompt,
  buildArchitecturePrompt,
  buildRefinementPrompt,
  buildCompletionPrompt,
  buildReviewPrompt,
  buildHandoffPrompt,
} from "./prompts.js";

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get all SPARC phases in order
 */
export function getSparcPhases(): string[] {
  return ["specification", "pseudocode", "architecture", "refinement", "completion"];
}

/**
 * Get the next phase in the SPARC sequence
 */
export function getNextSparcPhase(currentPhase: string): string | null {
  const phases = getSparcPhases();
  const currentIndex = phases.indexOf(currentPhase);
  if (currentIndex === -1 || currentIndex === phases.length - 1) {
    return null;
  }
  return phases[currentIndex + 1] ?? null;
}

/**
 * Get the previous phase in the SPARC sequence
 */
export function getPreviousSparcPhase(currentPhase: string): string | null {
  const phases = getSparcPhases();
  const currentIndex = phases.indexOf(currentPhase);
  if (currentIndex <= 0) {
    return null;
  }
  return phases[currentIndex - 1] ?? null;
}

/**
 * Check if a phase is valid
 */
export function isValidSparcPhase(phase: string): boolean {
  return getSparcPhases().includes(phase);
}

/**
 * Get default agent for a phase
 */
export function getDefaultAgentForPhase(phase: string): string {
  const agentMap: Record<string, string> = {
    specification: "specification_agent",
    pseudocode: "pseudocode_agent",
    architecture: "architecture_agent",
    refinement: "refinement_agent",
    completion: "completion_agent",
  };
  return agentMap[phase] || "coordinator";
}

/**
 * Get phase description
 */
export function getPhaseDescription(phase: string): string {
  const descriptions: Record<string, string> = {
    specification: "Define what to build - requirements, goals, constraints",
    pseudocode: "Design the algorithm and control flow",
    architecture: "Design system structure and components",
    refinement: "Iteratively improve and optimize",
    completion: "Verify and finalize deliverables",
  };
  return descriptions[phase] || "Unknown phase";
}
