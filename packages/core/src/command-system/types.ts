/**
 * Command System - Shared Types and Definitions
 * Used by both web and terminal interfaces
 */

// ============================================
// Command Types
// ============================================

export type CommandType = 'prompt' | 'local' | 'local-jsx';

export type CommandCategory =
  | 'context'
  | 'session'
  | 'agent'
  | 'skill'
  | 'task'
  | 'config'
  | 'utility'
  | 'system';

export interface CommandArgument {
  name: string;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'enum';
  required?: boolean;
  default?: unknown;
  choices?: string[];
}

export interface CommandDefinition {
  name: string;
  description: string;
  type: CommandType;
  category: CommandCategory;
  aliases?: string[];
  arguments?: CommandArgument[];
  examples?: string[];
  /** For prompt type: the system prompt to use */
  systemPrompt?: string;
  /** For local type: the handler function name */
  handler?: string;
  /** For local-jsx type: the component to render */
  component?: string;
  /** Whether this command requires a session to be active */
  requiresSession?: boolean;
  /** Whether this command can be used in terminal */
  terminalEnabled?: boolean;
  /** Whether this command can be used in web */
  webEnabled?: boolean;
}

// ============================================
// Command Execution Types
// ============================================

export interface CommandExecutionRequest {
  command: string;
  arguments?: Record<string, unknown>;
  sessionId?: string;
  context?: {
    cwd?: string;
    messages?: Array<{ role: string; content: string }>;
    metadata?: Record<string, unknown>;
  };
}

export interface CommandExecutionResponse {
  success: boolean;
  command: string;
  type: CommandType;
  /** For prompt type: the model response */
  content?: string;
  /** For local type: execution result data */
  data?: unknown;
  /** For local-jsx type: component props/state */
  componentState?: Record<string, unknown>;
  /** Error message if execution failed */
  error?: string;
  /** Whether the session was modified */
  sessionModified?: boolean;
  /** New session state if modified */
  sessionState?: Record<string, unknown>;
}

// ============================================
// Command Context Types (for terminal)
// ============================================

export interface TerminalCommandContext {
  args: string[];
  flags: Record<string, unknown>;
  sessionId?: string;
  cwd: string;
  interactive: boolean;
}

// ============================================
// Command Registry Interface
// ============================================

export interface CommandRegistry {
  commands: Map<string, CommandDefinition>;
  categories: Map<CommandCategory, string[]>;
  register(command: CommandDefinition): void;
  unregister(name: string): void;
  get(name: string): CommandDefinition | undefined;
  getByAlias(alias: string): CommandDefinition | undefined;
  list(category?: CommandCategory): CommandDefinition[];
  search(query: string): CommandDefinition[];
}
