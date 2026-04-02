# SPARC Methodology Implementation

A comprehensive implementation of the SPARC development methodology with multi-agent orchestration.

## What is SPARC?

SPARC is a structured development methodology consisting of 5 phases:

1. **S**pecification - Define what to build (requirements, goals, constraints)
2. **P**seudocode - Design the algorithm and control flow
3. **A**rchitecture - Design system structure and components
4. **R**efinement - Iteratively improve and optimize
5. **C**ompletion - Verify and finalize deliverables

## Installation

```typescript
import {
  SparcOrchestrator,
  createSparcOrchestrator,
  SpecificationAgent,
  PseudocodeAgent,
  ArchitectureAgent,
  RefinementAgent,
  CompletionAgent,
} from "@mroute/core";
```

## Quick Start

```typescript
import { createSparcOrchestrator } from "@mroute/core";

// Create orchestrator
const orchestrator = createSparcOrchestrator({
  enableReviews: true,
  maxRefinementIterations: 3,
  qualityThreshold: 0.85,
});

// Initialize
await orchestrator.initialize();

// Listen to events
orchestrator.on("workflow:started", ({ workflowId }) => {
  console.log(`Workflow ${workflowId} started`);
});

orchestrator.on("workflow:phase:completed", ({ phase, result }) => {
  console.log(`Phase ${phase} completed with status: ${result.status}`);
});

orchestrator.on("workflow:completed", ({ workflowId, output }) => {
  console.log(`Workflow ${workflowId} completed!`);
  console.log(`Quality score: ${output.qualityScore}`);
});

// Start a workflow
const workflowId = await orchestrator.startWorkflow(
  "my-feature",
  {
    requirements: "Build a user authentication API with JWT tokens",
    context: "Part of a microservices architecture",
    constraints: ["Must handle 1000 req/sec", "Response time < 200ms"],
    successCriteria: ["Login works", "Token refresh works", "Logout works"],
  }
);
```

## SPARC Phases

### 1. Specification Phase

The Specification Agent analyzes requirements and produces:
- Problem statement
- Goals and objectives
- Functional and non-functional requirements
- Constraints and risks
- Success metrics

```typescript
const agent = new SpecificationAgent();
const result = await agent.execute(
  {
    requirements: "Build a feature",
    constraints: ["Must be scalable"],
  },
  { workflowId: "wf-1", phase: "specification" }
);
```

### 2. Pseudocode Phase

The Pseudocode Agent designs:
- Algorithm overview
- Step-by-step pseudocode
- Time/space complexity analysis
- Data structures
- Control flow

```typescript
const agent = new PseudocodeAgent();
const result = await agent.execute(
  { specification: specOutput },
  { workflowId: "wf-1", phase: "pseudocode" }
);
```

### 3. Architecture Phase

The Architecture Agent designs:
- System overview
- Component structure
- API contracts
- Database schema
- Data flow
- Technology stack

```typescript
const agent = new ArchitectureAgent();
const result = await agent.execute(
  { specification: specOutput, pseudocode: pseudoOutput },
  { workflowId: "wf-1", phase: "architecture" }
);
```

### 4. Refinement Phase

The Refinement Agent:
- Optimizes code
- Iterates until quality threshold is met
- Generates test plans
- Updates documentation

```typescript
const agent = new RefinementAgent();
const result = await agent.execute(
  {
    specification: specOutput,
    pseudocode: pseudoOutput,
    architecture: archOutput,
    focusAreas: ["performance", "readability", "testing"],
  },
  { workflowId: "wf-1", phase: "refinement", iteration: 1 }
);
```

### 5. Completion Phase

The Completion Agent:
- Verifies implementation
- Runs acceptance tests
- Generates handoff documentation
- Documents lessons learned

```typescript
const agent = new CompletionAgent();
const result = await agent.execute(
  {
    specification: specOutput,
    pseudocode: pseudoOutput,
    architecture: archOutput,
    refinement: refinementOutput,
    code: finalCode,
  },
  { workflowId: "wf-1", phase: "completion" }
);
```

## Orchestrator Configuration

```typescript
const orchestrator = createSparcOrchestrator({
  // Enable parallel execution where possible
  enableParallelism: false,

  // Maximum refinement iterations
  maxRefinementIterations: 3,

  // Quality threshold for completion (0-1)
  qualityThreshold: 0.85,

  // Enable review between phases
  enableReviews: true,

  // Auto-retry failed phases
  autoRetry: true,

  // Maximum retries per phase
  maxRetries: 2,

  // Timeout per phase (ms)
  phaseTimeoutMs: 120000,

  // LLM provider configuration per phase
  providerConfig: {
    specification: "claude-3-5-sonnet-20241022",
    pseudocode: "claude-3-5-sonnet-20241022",
    architecture: "claude-3-5-sonnet-20241022",
    refinement: "claude-3-opus-20240229",
    completion: "claude-3-5-sonnet-20241022",
  },
});
```

## Events

The orchestrator emits events throughout the workflow:

```typescript
orchestrator.on("workflow:started", ({ workflowId, input }) => {});
orchestrator.on("workflow:phase:started", ({ workflowId, phase }) => {});
orchestrator.on("workflow:phase:completed", ({ workflowId, phase, result }) => {});
orchestrator.on("workflow:phase:failed", ({ workflowId, phase, error }) => {});
orchestrator.on("workflow:review:requested", ({ workflowId, phase, output }) => {});
orchestrator.on("workflow:review:approved", ({ workflowId, phase, feedback }) => {});
orchestrator.on("workflow:review:rejected", ({ workflowId, phase, feedback }) => {});
orchestrator.on("workflow:completed", ({ workflowId, output }) => {});
orchestrator.on("workflow:failed", ({ workflowId, error }) => {});
orchestrator.on("agent:assigned", ({ workflowId, phase, agentId }) => {});
```

## Utility Functions

```typescript
import {
  getSparcPhases,          // Get all 5 phases
  getNextSparcPhase,       // Get next phase in sequence
  getPreviousSparcPhase,   // Get previous phase
  isValidSparcPhase,       // Check if phase is valid
  getPhaseDescription,     // Get human-readable description
  getDefaultAgentForPhase, // Get default agent for phase
} from "@mroute/core";
```

## Agent Management

```typescript
// Get agent info
const agent = orchestrator.getAgent("specification_agent");

// Get all agents for a role
const specAgents = orchestrator.getAgentsByRole("specification_agent");

// Get available (idle) agent
const available = orchestrator.getAvailableAgent("specification_agent");

// Update agent status
orchestrator.updateAgentStatus("specification_agent", "busy");

// Get orchestrator stats
const stats = orchestrator.getStats();
// { totalAgents, activeAgents, totalWorkflows, completedWorkflows, failedWorkflows }
```

## Workflow Management

```typescript
// Start workflow
const workflowId = await orchestrator.startWorkflow("name", input);

// Get workflow
const workflow = orchestrator.getWorkflow(workflowId);

// Get all workflows
const workflows = orchestrator.getAllWorkflows();

// Pause workflow
orchestrator.pauseWorkflow(workflowId);

// Resume workflow
orchestrator.resumeWorkflow(workflowId);
```

## Prompts

The SPARC module includes pre-built prompts for each phase:

```typescript
import {
  SPECIFICATION_SYSTEM_PROMPT,
  PSEUDOCODE_SYSTEM_PROMPT,
  ARCHITECTURE_SYSTEM_PROMPT,
  REFINEMENT_SYSTEM_PROMPT,
  COMPLETION_SYSTEM_PROMPT,
  REVIEW_SYSTEM_PROMPT,
  ORCHESTRATOR_SYSTEM_PROMPT,
  buildSpecificationPrompt,
  buildPseudocodePrompt,
  buildArchitecturePrompt,
  buildRefinementPrompt,
  buildCompletionPrompt,
} from "@mroute/core";
```

## Architecture

The SPARC implementation consists of:

- **SparcOrchestrator**: Central coordinator managing workflows and agents
- **SparcAgentBase**: Base class for all specialized agents
- **5 Specialized Agents**: One for each SPARC phase
- **Type System**: Complete TypeScript types for all inputs/outputs
- **Prompt System**: Pre-built prompts for LLM interactions

## Integration with Queen Coordinator

SPARC works alongside the Queen Coordinator for weighted consensus:

```typescript
import { createSparcOrchestrator, createQueenCoordinator } from "@mroute/core";

const orchestrator = createSparcOrchestrator();
const queen = createQueenCoordinator();

// Use Queen's consensus for important architectural decisions
const result = await queen.weighted(
  "resource-allocation",
  { agentId: "architecture_agent", resource: "compute" },
  "Allocate resources for architecture phase",
  "coordinator_agent"
);

if (result.approved) {
  await orchestrator.startWorkflow("arch-design", input);
}
```

## Testing

Run the test suite:

```bash
cd packages/core
npm test -- test/sparc.test.ts
```

## License

MIT
