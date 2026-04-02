/**
 * Workflow Validation Utilities
 * JSON Schema validation for workflow definitions
 */

import type {
  WorkflowDefinition,
  WorkflowStep,
  WorkflowVariable,
  StepType,
  ErrorStrategy,
} from './workflow-engine';

export interface ValidationError {
  path: string;
  message: string;
  code: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

const VALID_STEP_TYPES: StepType[] = ['agent', 'tool', 'condition', 'loop', 'parallel', 'wait'];
const VALID_ERROR_STRATEGIES: ErrorStrategy[] = ['stop', 'continue', 'retry'];
const VALID_VARIABLE_TYPES = ['string', 'number', 'boolean', 'array', 'object'];

/**
 * Validate a workflow definition
 */
export function validateWorkflow(workflow: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (!workflow || typeof workflow !== 'object') {
    return { valid: false, errors: [{ path: '', message: 'Workflow must be an object', code: 'INVALID_TYPE' }] };
  }

  const w = workflow as Record<string, unknown>;

  // Required fields
  if (!w.name || typeof w.name !== 'string') {
    errors.push({ path: 'name', message: 'Workflow name is required and must be a string', code: 'REQUIRED' });
  }

  if (!w.steps || !Array.isArray(w.steps) || w.steps.length === 0) {
    errors.push({ path: 'steps', message: 'Workflow must have at least one step', code: 'REQUIRED' });
  } else {
    // Validate each step
    for (let i = 0; i < w.steps.length; i++) {
      const stepErrors = validateStep(w.steps[i], i);
      errors.push(...stepErrors.map(e => ({ ...e, path: `steps[${i}].${e.path}` })));
    }

    // Check for duplicate step IDs
    const stepIds = w.steps.map((s: unknown) => (s as WorkflowStep)?.id).filter(Boolean);
    const uniqueIds = new Set(stepIds);
    if (uniqueIds.size !== stepIds.length) {
      errors.push({ path: 'steps', message: 'Step IDs must be unique', code: 'DUPLICATE_ID' });
    }
  }

  // Validate variables if present
  if (w.variables) {
    if (!Array.isArray(w.variables)) {
      errors.push({ path: 'variables', message: 'Variables must be an array', code: 'INVALID_TYPE' });
    } else {
      for (let i = 0; i < w.variables.length; i++) {
        const varErrors = validateVariable(w.variables[i], i);
        errors.push(...varErrors.map(e => ({ ...e, path: `variables[${i}].${e.path}` })));
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a workflow step
 */
function validateStep(step: unknown, index: number): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!step || typeof step !== 'object') {
    return [{ path: '', message: `Step ${index} must be an object`, code: 'INVALID_TYPE' }];
  }

  const s = step as Record<string, unknown>;

  // Required fields
  if (!s.id || typeof s.id !== 'string') {
    errors.push({ path: 'id', message: 'Step ID is required', code: 'REQUIRED' });
  }

  if (!s.name || typeof s.name !== 'string') {
    errors.push({ path: 'name', message: 'Step name is required', code: 'REQUIRED' });
  }

  if (!s.type || typeof s.type !== 'string') {
    errors.push({ path: 'type', message: 'Step type is required', code: 'REQUIRED' });
  } else if (!VALID_STEP_TYPES.includes(s.type as StepType)) {
    errors.push({ path: 'type', message: `Invalid step type: ${s.type}`, code: 'INVALID_VALUE' });
  }

  // Type-specific validation
  const stepType = s.type as StepType;

  switch (stepType) {
    case 'agent':
      if (!s.agent || typeof s.agent !== 'object') {
        errors.push({ path: 'agent', message: 'Agent configuration is required for agent steps', code: 'REQUIRED' });
      } else {
        const agent = s.agent as Record<string, unknown>;
        if (!agent.prompt || typeof agent.prompt !== 'string') {
          errors.push({ path: 'agent.prompt', message: 'Agent prompt is required', code: 'REQUIRED' });
        }
      }
      break;

    case 'tool':
      if (!s.tool || typeof s.tool !== 'object') {
        errors.push({ path: 'tool', message: 'Tool configuration is required for tool steps', code: 'REQUIRED' });
      } else {
        const tool = s.tool as Record<string, unknown>;
        if (!tool.name || typeof tool.name !== 'string') {
          errors.push({ path: 'tool.name', message: 'Tool name is required', code: 'REQUIRED' });
        }
      }
      break;

    case 'condition':
      if (!s.conditionConfig && !s.condition) {
        errors.push({ path: 'conditionConfig', message: 'Condition configuration is required for condition steps', code: 'REQUIRED' });
      }
      break;

    case 'loop':
      if (!s.loop || typeof s.loop !== 'object') {
        errors.push({ path: 'loop', message: 'Loop configuration is required for loop steps', code: 'REQUIRED' });
      } else {
        const loop = s.loop as Record<string, unknown>;
        if (!loop.items || typeof loop.items !== 'string') {
          errors.push({ path: 'loop.items', message: 'Loop items expression is required', code: 'REQUIRED' });
        }
        if (!loop.itemVar || typeof loop.itemVar !== 'string') {
          errors.push({ path: 'loop.itemVar', message: 'Loop item variable name is required', code: 'REQUIRED' });
        }
        if (!loop.steps || !Array.isArray(loop.steps) || loop.steps.length === 0) {
          errors.push({ path: 'loop.steps', message: 'Loop must have at least one step', code: 'REQUIRED' });
        }
      }
      break;

    case 'parallel':
      if (!s.parallel || typeof s.parallel !== 'object') {
        errors.push({ path: 'parallel', message: 'Parallel configuration is required for parallel steps', code: 'REQUIRED' });
      } else {
        const parallel = s.parallel as Record<string, unknown>;
        if (!parallel.steps || !Array.isArray(parallel.steps) || parallel.steps.length === 0) {
          errors.push({ path: 'parallel.steps', message: 'Parallel must have at least one step', code: 'REQUIRED' });
        }
      }
      break;

    case 'wait':
      if (!s.wait || typeof s.wait !== 'object') {
        errors.push({ path: 'wait', message: 'Wait configuration is required for wait steps', code: 'REQUIRED' });
      } else {
        const wait = s.wait as Record<string, unknown>;
        if (typeof wait.durationMs !== 'number' || wait.durationMs < 0) {
          errors.push({ path: 'wait.durationMs', message: 'Wait duration must be a positive number', code: 'INVALID_VALUE' });
        }
      }
      break;
  }

  // Validate error strategy
  if (s.onError && !VALID_ERROR_STRATEGIES.includes(s.onError as ErrorStrategy)) {
    errors.push({ path: 'onError', message: `Invalid error strategy: ${s.onError}`, code: 'INVALID_VALUE' });
  }

  return errors;
}

/**
 * Validate a workflow variable
 */
function validateVariable(variable: unknown, index: number): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!variable || typeof variable !== 'object') {
    return [{ path: '', message: `Variable ${index} must be an object`, code: 'INVALID_TYPE' }];
  }

  const v = variable as Record<string, unknown>;

  if (!v.name || typeof v.name !== 'string') {
    errors.push({ path: 'name', message: 'Variable name is required', code: 'REQUIRED' });
  }

  if (!v.type || typeof v.type !== 'string') {
    errors.push({ path: 'type', message: 'Variable type is required', code: 'REQUIRED' });
  } else if (!VALID_VARIABLE_TYPES.includes(v.type)) {
    errors.push({ path: 'type', message: `Invalid variable type: ${v.type}`, code: 'INVALID_VALUE' });
  }

  return errors;
}

/**
 * Sanitize a workflow definition (fill in defaults, normalize)
 */
export function sanitizeWorkflow(workflow: Partial<WorkflowDefinition>): WorkflowDefinition {
  const sanitized: WorkflowDefinition = {
    id: workflow.id ?? `wf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: workflow.name ?? 'Unnamed Workflow',
    description: workflow.description,
    version: workflow.version ?? '1.0.0',
    variables: (workflow.variables ?? []).map(sanitizeVariable),
    steps: (workflow.steps ?? []).map(sanitizeStep),
    triggers: workflow.triggers,
  };

  return sanitized;
}

function sanitizeVariable(variable: Partial<WorkflowVariable>): WorkflowVariable {
  return {
    name: variable.name ?? 'unnamed',
    type: variable.type ?? 'string',
    default: variable.default,
    required: variable.required ?? false,
    description: variable.description,
  };
}

function sanitizeStep(step: Partial<WorkflowStep>): WorkflowStep {
  return {
    id: step.id ?? `step-${Math.random().toString(36).slice(2, 8)}`,
    name: step.name ?? 'Unnamed Step',
    type: step.type ?? 'wait',
    description: step.description,
    condition: step.condition,
    enabled: step.enabled ?? true,
    maxRetries: step.maxRetries ?? 0,
    retryDelayMs: step.retryDelayMs ?? 1000,
    timeoutMs: step.timeoutMs,
    agent: step.agent,
    tool: step.tool,
    conditionConfig: step.conditionConfig,
    loop: step.loop,
    parallel: step.parallel,
    wait: step.wait,
    inputs: step.inputs,
    outputs: step.outputs,
    onError: step.onError ?? 'stop',
    onErrorStepId: step.onErrorStepId,
  } as WorkflowStep;
}

/**
 * Validate and throw if invalid
 */
export function validateWorkflowOrThrow(workflow: unknown): asserts workflow is WorkflowDefinition {
  const result = validateWorkflow(workflow);
  if (!result.valid) {
    const messages = result.errors.map(e => `${e.path}: ${e.message}`).join('\n');
    throw new Error(`Workflow validation failed:\n${messages}`);
  }
}
