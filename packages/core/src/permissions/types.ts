/**
 * Permission System Types
 * Core type definitions for the mRoute permission system
 */

export type PermissionMode =
  | 'default'        // Ask for dangerous tools
  | 'acceptEdits'    // Auto-accept file edits
  | 'bypassPermissions' // Ask only once per session
  | 'dontAsk'        // Fully automatic - dangerous
  | 'plan'           // Require plan approval
  | 'auto'           // Auto mode with classifier
  | 'bubble';        // Bubble up to user

export type PermissionDecision = 'allow' | 'deny' | 'ask';

export type PermissionRuleType = 'tool' | 'path' | 'glob' | 'command';

export interface PermissionRule {
  id: string;
  name: string;
  type: PermissionRuleType;
  pattern: string;
  decision: PermissionDecision;
  description?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  scope?: 'global' | 'project' | 'session';
  priority: number; // Higher number = higher priority
}

export interface PermissionRequest {
  id: string;
  tool: string;
  arguments: Record<string, unknown>;
  description: string;
  timestamp: string;
  context?: {
    cwd?: string;
    file?: string;
    line?: number;
  };
}

export interface PendingApproval {
  id: string;
  request: PermissionRequest;
  status: 'pending' | 'approved' | 'denied';
  requestedAt: string;
  decidedAt?: string;
  autoExpireAt?: string;
}

export interface PermissionModeConfig {
  mode: PermissionMode;
  description: string;
  autoAccept?: string[];
  autoDeny?: string[];
  requireConfirmation?: boolean;
  maxAutoAcceptPerSession?: number;
}

export interface PermissionSettings {
  currentMode: PermissionMode;
  rules: PermissionRule[];
  pendingApprovals: PendingApproval[];
  sessionApprovals: Map<string, PermissionDecision>;
  history: PermissionDecisionRecord[];
}

export interface PermissionDecisionRecord {
  id: string;
  requestId: string;
  tool: string;
  decision: PermissionDecision;
  timestamp: string;
  mode: PermissionMode;
  ruleId?: string;
  duration?: number; // How long the decision took
}

export interface PermissionCheckResult {
  decision: PermissionDecision;
  rule?: PermissionRule;
  reason: string;
  expiresAt?: string;
}

// Dangerous tools that trigger permission checks
export const DANGEROUS_TOOLS = [
  'Bash',           // Command execution
  'Write',          // File creation/overwriting
  'Edit',           // File modification
  'Delete',         // File deletion
  'Execute',        // Code execution
  'Skill',          // Skill execution
  'Workflow',       // Workflow execution
  'Agent',          // Agent spawning
  'CronCreate',     // Scheduled tasks
  'RemoteTrigger',  // Remote operations
];

// Tools that are generally safe
export const SAFE_TOOLS = [
  'Read',
  'Glob',
  'Grep',
  'TaskList',
  'TaskGet',
];

export const PERMISSION_MODE_CONFIGS: Record<PermissionMode, PermissionModeConfig> = {
  default: {
    mode: 'default',
    description: 'Ask for permission when using dangerous tools',
    requireConfirmation: true,
  },
  acceptEdits: {
    mode: 'acceptEdits',
    description: 'Auto-accept file edits, ask for other dangerous operations',
    autoAccept: ['Edit', 'Write'],
    requireConfirmation: true,
  },
  bypassPermissions: {
    mode: 'bypassPermissions',
    description: 'Ask only once per session for each type of operation',
    requireConfirmation: true,
  },
  dontAsk: {
    mode: 'dontAsk',
    description: 'Fully automatic - dangerous!',
    requireConfirmation: false,
  },
  plan: {
    mode: 'plan',
    description: 'Require plan approval before any changes',
    requireConfirmation: true,
    maxAutoAcceptPerSession: 0,
  },
  auto: {
    mode: 'auto',
    description: 'Auto mode with AI classifier for risk assessment',
    requireConfirmation: false,
  },
  bubble: {
    mode: 'bubble',
    description: 'Bubble up all permission requests to the user',
    requireConfirmation: true,
  },
};
