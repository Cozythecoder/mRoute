/**
 * Command System - Command Definitions
 * All available commands for web and terminal
 */

import type { CommandDefinition, CommandCategory, CommandRegistry } from './types.js';

export const commandDefinitions: CommandDefinition[] = [
  // ============================================
  // Context Commands
  // ============================================
  {
    name: '/compact',
    description: 'Compact conversation history by summarizing older messages',
    type: 'prompt',
    category: 'context',
    aliases: ['/compress'],
    arguments: [
      {
        name: 'threshold',
        description: 'Number of messages before compacting',
        type: 'number',
        default: 20
      },
      {
        name: 'preserveRecent',
        description: 'Number of recent messages to preserve unchanged',
        type: 'number',
        default: 5
      }
    ],
    examples: ['/compact', '/compact 30 10'],
    systemPrompt: `You are a conversation compaction assistant. Your task is to:
1. Analyze the conversation history provided
2. Create a concise summary of the key points, decisions, and context from older messages
3. Preserve the full content of the most recent messages (as specified by preserveRecent)
4. Return a compacted version that maintains all important context while reducing token count

Format your response as:
---SUMMARY---
[Concise summary of older context]
---PRESERVED---
[The recent messages that should be kept verbatim]`,
    requiresSession: true,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/context',
    description: 'Show current conversation context and token usage',
    type: 'local',
    category: 'context',
    aliases: ['/ctx', '/info'],
    arguments: [
      {
        name: 'detailed',
        description: 'Show detailed context breakdown',
        type: 'boolean',
        default: false
      }
    ],
    examples: ['/context', '/context --detailed'],
    handler: 'showContext',
    requiresSession: true,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/summary',
    description: 'Generate a summary of the current conversation',
    type: 'prompt',
    category: 'context',
    aliases: ['/summarize'],
    arguments: [
      {
        name: 'style',
        description: 'Summary style: brief, detailed, or bullet',
        type: 'enum',
        choices: ['brief', 'detailed', 'bullet'],
        default: 'brief'
      }
    ],
    examples: ['/summary', '/summary detailed'],
    systemPrompt: `You are a conversation summarization assistant. Provide a {{style}} summary of the conversation:
- For "brief": 1-2 sentences capturing the main topic and outcome
- For "detailed": Comprehensive summary with key points, decisions, and action items
- For "bullet": Bullet-point list of main topics and decisions

Focus on:
- Main topics discussed
- Key decisions made
- Action items or next steps
- Important context to preserve`,
    requiresSession: true,
    terminalEnabled: true,
    webEnabled: true
  },

  // ============================================
  // Session Commands
  // ============================================
  {
    name: '/branch',
    description: 'Create a new branch/session from the current conversation',
    type: 'local',
    category: 'session',
    aliases: ['/fork', '/new'],
    arguments: [
      {
        name: 'name',
        description: 'Name for the new session/branch',
        type: 'string',
        required: true
      },
      {
        name: 'preserveHistory',
        description: 'Copy conversation history to new session',
        type: 'boolean',
        default: true
      }
    ],
    examples: ['/branch feature-exploration', '/branch bug-fix false'],
    handler: 'createBranch',
    requiresSession: true,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/resume',
    description: 'Resume a previous session',
    type: 'local-jsx',
    category: 'session',
    aliases: ['/switch', '/load'],
    arguments: [
      {
        name: 'sessionId',
        description: 'ID of the session to resume',
        type: 'string'
      }
    ],
    examples: ['/resume', '/resume session-123'],
    handler: 'resumeSession',
    component: 'SessionSelector',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/teleport',
    description: 'Navigate to a specific point in conversation history',
    type: 'local-jsx',
    category: 'session',
    aliases: ['/goto', '/jump'],
    arguments: [
      {
        name: 'index',
        description: 'Message index to jump to',
        type: 'number'
      }
    ],
    examples: ['/teleport', '/teleport 10'],
    handler: 'teleportToMessage',
    component: 'MessageNavigator',
    requiresSession: true,
    terminalEnabled: false,
    webEnabled: true
  },

  // ============================================
  // Agent Commands
  // ============================================
  {
    name: '/skills',
    description: 'List available skills and their status',
    type: 'local',
    category: 'skill',
    aliases: ['/skill', '/abilities'],
    arguments: [
      {
        name: 'category',
        description: 'Filter by category',
        type: 'string'
      },
      {
        name: 'active',
        description: 'Show only active skills',
        type: 'boolean',
        default: false
      }
    ],
    examples: ['/skills', '/skills code', '/skills --active'],
    handler: 'listSkills',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/agents',
    description: 'List and manage active agents',
    type: 'local-jsx',
    category: 'agent',
    aliases: ['/agent'],
    arguments: [
      {
        name: 'action',
        description: 'Action to perform: list, spawn, kill, or status',
        type: 'enum',
        choices: ['list', 'spawn', 'kill', 'status'],
        default: 'list'
      }
    ],
    examples: ['/agents', '/agents spawn', '/agents kill agent-123'],
    handler: 'manageAgents',
    component: 'AgentManager',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/tasks',
    description: 'List and manage tasks',
    type: 'local-jsx',
    category: 'task',
    aliases: ['/task', '/todo'],
    arguments: [
      {
        name: 'action',
        description: 'Action: list, create, complete, or cancel',
        type: 'enum',
        choices: ['list', 'create', 'complete', 'cancel'],
        default: 'list'
      }
    ],
    examples: ['/tasks', '/tasks create "Review PR"', '/tasks complete task-1'],
    handler: 'manageTasks',
    component: 'TaskManager',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },

  // ============================================
  // Config Commands
  // ============================================
  {
    name: '/config',
    description: 'View or modify configuration settings',
    type: 'local-jsx',
    category: 'config',
    aliases: ['/conf', '/cfg'],
    arguments: [
      {
        name: 'key',
        description: 'Configuration key to view or set',
        type: 'string'
      },
      {
        name: 'value',
        description: 'Value to set (if modifying)',
        type: 'string'
      }
    ],
    examples: ['/config', '/config provider', '/config provider anthropic'],
    handler: 'manageConfig',
    component: 'ConfigEditor',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/settings',
    description: 'Open settings interface',
    type: 'local-jsx',
    category: 'config',
    aliases: ['/prefs', '/options'],
    arguments: [],
    examples: ['/settings'],
    handler: 'openSettings',
    component: 'SettingsPanel',
    requiresSession: false,
    terminalEnabled: false,
    webEnabled: true
  },

  // ============================================
  // Utility Commands
  // ============================================
  {
    name: '/cost',
    description: 'Show cost and usage statistics',
    type: 'local',
    category: 'utility',
    aliases: ['/price', '/tokens'],
    arguments: [
      {
        name: 'period',
        description: 'Time period: session, day, week, or month',
        type: 'enum',
        choices: ['session', 'day', 'week', 'month', 'all'],
        default: 'session'
      }
    ],
    examples: ['/cost', '/cost week'],
    handler: 'showCost',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/usage',
    description: 'Show detailed usage analytics',
    type: 'local-jsx',
    category: 'utility',
    aliases: ['/stats', '/analytics'],
    arguments: [
      {
        name: 'provider',
        description: 'Filter by provider',
        type: 'string'
      }
    ],
    examples: ['/usage', '/usage anthropic'],
    handler: 'showUsage',
    component: 'UsageDashboard',
    requiresSession: false,
    terminalEnabled: false,
    webEnabled: true
  },

  // ============================================
  // System Commands
  // ============================================
  {
    name: '/help',
    description: 'Show help for commands',
    type: 'local',
    category: 'system',
    aliases: ['/h', '/?'],
    arguments: [
      {
        name: 'command',
        description: 'Specific command to get help for',
        type: 'string'
      }
    ],
    examples: ['/help', '/help compact', '/help context'],
    handler: 'showHelp',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/clear',
    description: 'Clear the screen or conversation',
    type: 'local',
    category: 'system',
    aliases: ['/cls'],
    arguments: [
      {
        name: 'history',
        description: 'Clear conversation history too',
        type: 'boolean',
        default: false
      }
    ],
    examples: ['/clear', '/clear true'],
    handler: 'clearScreen',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  },
  {
    name: '/exit',
    description: 'Exit the current session or CLI',
    type: 'local',
    category: 'system',
    aliases: ['/quit', '/bye', '/q'],
    arguments: [
      {
        name: 'save',
        description: 'Save session before exiting',
        type: 'boolean',
        default: true
      }
    ],
    examples: ['/exit', '/exit false'],
    handler: 'exitSession',
    requiresSession: false,
    terminalEnabled: true,
    webEnabled: true
  }
];

export const commandRegistry: CommandRegistry = {
  commands: new Map(commandDefinitions.map(cmd => [cmd.name, cmd])),
  categories: new Map(),

  register(command: CommandDefinition) {
    this.commands.set(command.name, command);
    // Update categories
    const existing = this.categories.get(command.category) ?? [];
    if (!existing.includes(command.name)) {
      this.categories.set(command.category, [...existing, command.name]);
    }
  },

  unregister(name: string) {
    const cmd = this.commands.get(name);
    if (cmd) {
      this.commands.delete(name);
      // Remove from categories
      const existing = this.categories.get(cmd.category) ?? [];
      this.categories.set(
        cmd.category,
        existing.filter(n => n !== name)
      );
    }
  },

  get(name: string): CommandDefinition | undefined {
    // Direct match
    if (this.commands.has(name)) {
      return this.commands.get(name);
    }
    // Alias match
    for (const cmd of commandDefinitions) {
      if (cmd.aliases?.includes(name)) {
        return cmd;
      }
    }
    return undefined;
  },

  getByAlias(alias: string): CommandDefinition | undefined {
    for (const cmd of commandDefinitions) {
      if (cmd.aliases?.includes(alias)) {
        return cmd;
      }
    }
    return undefined;
  },

  list(category?: CommandCategory): CommandDefinition[] {
    if (category) {
      return commandDefinitions.filter(cmd => cmd.category === category);
    }
    return commandDefinitions;
  },

  search(query: string): CommandDefinition[] {
    const lowerQuery = query.toLowerCase();
    return commandDefinitions.filter(cmd =>
      cmd.name.toLowerCase().includes(lowerQuery) ||
      cmd.description.toLowerCase().includes(lowerQuery) ||
      cmd.aliases?.some(alias => alias.toLowerCase().includes(lowerQuery))
    );
  }
};
