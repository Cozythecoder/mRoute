/**
 * CLI Tool Registry
 * Central registry for AI CLI tools with metadata for installation, configuration, and capabilities
 */

// ============================================
// Type Definitions
// ============================================

export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'brew' | 'apt' | 'choco';
export type Platform = 'darwin' | 'linux' | 'win32';
export type ConnectionMode = 'api' | 'cli' | 'hybrid';

export interface CLIToolCapabilities {
  /** Supports streaming responses */
  streaming: boolean;
  /** Supports function/tool calling */
  toolCalling: boolean;
  /** Supports vision/image input */
  vision: boolean;
  /** Supports audio input/output */
  audio: boolean;
  /** Supports custom base URL / API proxy */
  customBaseUrl: boolean;
  /** Supports local/self-hosted models */
  localModels: boolean;
}

export interface InstallCommands {
  /** npm install command */
  npm?: string;
  /** yarn install command */
  yarn?: string;
  /** pnpm install command */
  pnpm?: string;
  /** Homebrew install command */
  brew?: string;
  /** apt install command (Ubuntu/Debian) */
  apt?: string;
  /** Chocolatey install command (Windows) */
  choco?: string;
  /** Custom install script URL */
  script?: string;
}

export interface CLITool {
  /** Unique identifier for the CLI tool */
  name: string;
  /** Human-readable display name */
  displayName: string;
  /** Brief description of the tool */
  description: string;
  /** Official website URL */
  website: string;
  /** npm package name (if applicable) */
  npmPackage?: string;
  /** GitHub repository URL */
  github?: string;
  /** Command to run the CLI (e.g., 'claude', 'codex') */
  cliCommand: string;
  /** Install commands by package manager */
  installCommands: InstallCommands;
  /** Command to check version (usually --version) */
  versionCommand: string;
  /** Minimum supported version */
  minVersion?: string;
  /** Latest known version */
  latestVersion?: string;
  /** Capabilities supported by this CLI */
  capabilities: CLIToolCapabilities;
  /** Path to config file (supports ~ for home directory) */
  configPath?: string;
  /** Environment variable for API key */
  envVar?: string;
  /** Supported connection modes */
  supportsModes: ConnectionMode[];
  /** Platform availability */
  platforms: Platform[];
  /** Default port for local server (if applicable) */
  defaultPort?: number;
  /** Auth/login command */
  authCommand?: string;
  /** Start/serve command (for local mode) */
  startCommand?: string;
  /** Check if CLI is installed command */
  checkCommand?: string;
  /** Icon identifier for UI */
  icon: string;
  /** Icon background color (CSS color) */
  iconBg: string;
  /** Icon foreground color (CSS color) */
  iconColor: string;
}

// ============================================
// CLI Tool Registry Data
// ============================================

export const CLI_REGISTRY: Record<string, CLITool> = {
  claude: {
    name: 'claude',
    displayName: 'Claude',
    description: 'Official Anthropic Claude CLI. Best for reasoning, coding, and long-context tasks.',
    website: 'https://claude.ai',
    npmPackage: '@anthropic-ai/claude-cli',
    github: 'https://github.com/anthropics/claude-cli',
    cliCommand: 'claude',
    installCommands: {
      npm: 'npm install -g @anthropic-ai/claude-cli',
      yarn: 'yarn global add @anthropic-ai/claude-cli',
      pnpm: 'pnpm add -g @anthropic-ai/claude-cli',
    },
    versionCommand: 'claude --version',
    minVersion: '0.1.0',
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: true,
      audio: false,
      customBaseUrl: true,
      localModels: false,
    },
    configPath: '~/.claude/config.json',
    envVar: 'ANTHROPIC_API_KEY',
    supportsModes: ['api', 'cli', 'hybrid'],
    platforms: ['darwin', 'linux', 'win32'],
    authCommand: 'claude auth login',
    icon: 'i-heroicons-sparkles',
    iconBg: 'rgba(217,119,6,0.12)',
    iconColor: '#d97706',
  },

  codex: {
    name: 'codex',
    displayName: 'OpenAI Codex',
    description: 'OpenAI Codex CLI for coding tasks. GPT-4o and o1 series models.',
    website: 'https://openai.com/codex',
    npmPackage: '@openai/codex',
    github: 'https://github.com/openai/codex',
    cliCommand: 'codex',
    installCommands: {
      npm: 'npm install -g @openai/codex',
      yarn: 'yarn global add @openai/codex',
      pnpm: 'pnpm add -g @openai/codex',
    },
    versionCommand: 'codex --version',
    minVersion: '0.1.0',
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: true,
      audio: false,
      customBaseUrl: true,
      localModels: false,
    },
    configPath: '~/.config/codex/config.json',
    envVar: 'OPENAI_API_KEY',
    supportsModes: ['api', 'cli', 'hybrid'],
    platforms: ['darwin', 'linux', 'win32'],
    authCommand: 'codex login',
    icon: 'i-heroicons-bolt',
    iconBg: 'rgba(16,185,129,0.12)',
    iconColor: '#10b981',
  },

  kimi: {
    name: 'kimi',
    displayName: 'Kimi (Moonshot)',
    description: 'Kimi K2.5 CLI with 256K context window. Optimized for long-document analysis.',
    website: 'https://www.moonshot.cn',
    npmPackage: 'kimi-cli',
    github: 'https://github.com/moonshot-ai/kimi-cli',
    cliCommand: 'kimi',
    installCommands: {
      npm: 'npm install -g kimi-cli',
      yarn: 'yarn global add kimi-cli',
      pnpm: 'pnpm add -g kimi-cli',
    },
    versionCommand: 'kimi --version',
    minVersion: '1.0.0',
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: true,
      audio: false,
      customBaseUrl: true,
      localModels: false,
    },
    configPath: '~/.kimi/config.json',
    envVar: 'MOONSHOT_API_KEY',
    supportsModes: ['api', 'cli', 'hybrid'],
    platforms: ['darwin', 'linux', 'win32'],
    authCommand: 'kimi auth',
    icon: 'i-heroicons-moon',
    iconBg: 'rgba(129,140,248,0.12)',
    iconColor: '#818cf8',
  },

  minimax: {
    name: 'minimax',
    displayName: 'MiniMax',
    description: 'MiniMax CLI for Chinese language models with strong multilingual capabilities.',
    website: 'https://www.minimaxi.com',
    npmPackage: 'minimax-cli',
    github: 'https://github.com/minimax-ai/minimax-cli',
    cliCommand: 'minimax',
    installCommands: {
      npm: 'npm install -g minimax-cli',
      yarn: 'yarn global add minimax-cli',
      pnpm: 'pnpm add -g minimax-cli',
    },
    versionCommand: 'minimax --version',
    minVersion: '1.0.0',
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: false,
      audio: true,
      customBaseUrl: true,
      localModels: false,
    },
    configPath: '~/.minimax/config.json',
    envVar: 'MINIMAX_API_KEY',
    supportsModes: ['api', 'cli', 'hybrid'],
    platforms: ['darwin', 'linux', 'win32'],
    authCommand: 'minimax login',
    icon: 'i-heroicons-chat-bubble-left-right',
    iconBg: 'rgba(236,72,153,0.12)',
    iconColor: '#ec4899',
  },

  ollama: {
    name: 'ollama',
    displayName: 'Ollama',
    description: 'Run Llama, Mistral, Gemma, and other open-source models locally.',
    website: 'https://ollama.com',
    github: 'https://github.com/ollama/ollama',
    cliCommand: 'ollama',
    installCommands: {
      brew: 'brew install ollama',
      script: 'https://ollama.com/install.sh',
    },
    versionCommand: 'ollama --version',
    minVersion: '0.1.0',
    capabilities: {
      streaming: true,
      toolCalling: false,
      vision: true,
      audio: false,
      customBaseUrl: true,
      localModels: true,
    },
    configPath: '~/.ollama/config.json',
    supportsModes: ['cli'],
    platforms: ['darwin', 'linux'],
    defaultPort: 11434,
    startCommand: 'ollama serve',
    checkCommand: 'ollama list',
    icon: 'i-heroicons-server',
    iconBg: 'rgba(96,165,250,0.12)',
    iconColor: '#60a5fa',
  },

  gemini: {
    name: 'gemini',
    displayName: 'Google Gemini',
    description: 'Official Google Gemini CLI for Gemini 2.0 Flash and 1.5 Pro models.',
    website: 'https://ai.google.dev/gemini',
    npmPackage: '@google/gemini-cli',
    github: 'https://github.com/google-gemini/gemini-cli',
    cliCommand: 'gemini',
    installCommands: {
      npm: 'npm install -g @google/gemini-cli',
      yarn: 'yarn global add @google/gemini-cli',
      pnpm: 'pnpm add -g @google/gemini-cli',
    },
    versionCommand: 'gemini --version',
    minVersion: '0.1.0',
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: true,
      audio: false,
      customBaseUrl: false,
      localModels: false,
    },
    configPath: '~/.gemini/config.json',
    envVar: 'GOOGLE_API_KEY',
    supportsModes: ['api', 'cli'],
    platforms: ['darwin', 'linux', 'win32'],
    authCommand: 'gemini auth',
    icon: 'i-heroicons-star',
    iconBg: 'rgba(59,130,246,0.12)',
    iconColor: '#3b82f6',
  },
};

// ============================================
// Helper Functions
// ============================================

/**
 * Get a CLI tool by name
 * @param name - The CLI tool identifier
 * @returns The CLITool configuration or undefined if not found
 */
export function getCLITool(name: string): CLITool | undefined {
  return CLI_REGISTRY[name.toLowerCase()];
}

/**
 * Get all registered CLI tools
 * @returns Array of all CLITool configurations
 */
export function getAllCLITools(): CLITool[] {
  return Object.values(CLI_REGISTRY);
}

/**
 * Get install command for a specific package manager
 * @param name - The CLI tool identifier
 * @param packageManager - The package manager to use
 * @returns The install command string or undefined if not supported
 */
export function getInstallCommand(
  name: string,
  packageManager: PackageManager
): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool) return undefined;

  const command = tool.installCommands[packageManager];
  if (command) return command;

  // Fallback to npm if the requested package manager is not available
  // and the tool has an npm package
  if (packageManager !== 'npm' && tool.npmPackage) {
    return tool.installCommands.npm;
  }

  return undefined;
}

/**
 * Get the best available install command for the current platform
 * @param name - The CLI tool identifier
 * @returns The recommended install command or undefined
 */
export function getRecommendedInstallCommand(name: string): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool) return undefined;

  const platform = process.platform as Platform;

  // Priority order based on platform
  if (platform === 'darwin' && tool.installCommands.brew) {
    return tool.installCommands.brew;
  }

  if (platform === 'linux' && tool.installCommands.apt) {
    return tool.installCommands.apt;
  }

  if (platform === 'win32' && tool.installCommands.choco) {
    return tool.installCommands.choco;
  }

  // Fallback to npm/yarn/pnpm in order of preference
  return (
    tool.installCommands.pnpm ||
    tool.installCommands.yarn ||
    tool.installCommands.npm ||
    tool.installCommands.script
  );
}

/**
 * Check if a CLI tool supports a specific platform
 * @param name - The CLI tool identifier
 * @param platform - The platform to check (defaults to current platform)
 * @returns True if supported, false otherwise
 */
export function supportsPlatform(
  name: string,
  platform: Platform = process.platform as Platform
): boolean {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool) return false;
  return tool.platforms.includes(platform);
}

/**
 * Get all CLI tools that support a specific connection mode
 * @param mode - The connection mode to filter by
 * @returns Array of CLITool configurations supporting the mode
 */
export function getToolsByMode(mode: ConnectionMode): CLITool[] {
  return Object.values(CLI_REGISTRY).filter((tool) =>
    tool.supportsModes.includes(mode)
  );
}

/**
 * Get all CLI tools that support a specific capability
 * @param capability - The capability to check for
 * @returns Array of CLITool configurations with the capability
 */
export function getToolsByCapability<K extends keyof CLIToolCapabilities>(
  capability: K
): CLITool[] {
  return Object.values(CLI_REGISTRY).filter(
    (tool) => tool.capabilities[capability]
  );
}

/**
 * Get CLI tools filtered by platform support
 * @param platform - The platform to filter by (defaults to current)
 * @returns Array of CLITool configurations available on the platform
 */
export function getToolsByPlatform(
  platform: Platform = process.platform as Platform
): CLITool[] {
  return Object.values(CLI_REGISTRY).filter((tool) =>
    tool.platforms.includes(platform)
  );
}

/**
 * Check if a CLI tool supports hybrid mode (CLI + custom API)
 * @param name - The CLI tool identifier
 * @returns True if hybrid mode is supported
 */
export function supportsHybrid(name: string): boolean {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool) return false;
  return tool.supportsModes.includes('hybrid');
}

/**
 * Get the version check command for a CLI tool
 * @param name - The CLI tool identifier
 * @returns The version command string or undefined
 */
export function getVersionCommand(name: string): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  return tool?.versionCommand;
}

/**
 * Get the auth/login command for a CLI tool
 * @param name - The CLI tool identifier
 * @returns The auth command string or undefined
 */
export function getAuthCommand(name: string): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  return tool?.authCommand;
}

/**
 * Get the start/serve command for a CLI tool
 * @param name - The CLI tool identifier
 * @returns The start command string or undefined
 */
export function getStartCommand(name: string): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  return tool?.startCommand;
}

/**
 * Resolve config path with home directory expansion
 * @param configPath - The config path (may contain ~)
 * @returns The resolved absolute path
 */
export function resolveConfigPath(configPath: string): string {
  if (configPath.startsWith('~/')) {
    const home = process.env.HOME || process.env.USERPROFILE || '~';
    return configPath.replace('~', home);
  }
  return configPath;
}

/**
 * Get the full config path for a CLI tool
 * @param name - The CLI tool identifier
 * @returns The resolved config path or undefined
 */
export function getConfigPath(name: string): string | undefined {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool?.configPath) return undefined;
  return resolveConfigPath(tool.configPath);
}

/**
 * Get all available install methods for a CLI tool
 * @param name - The CLI tool identifier
 * @returns Array of available package managers
 */
export function getAvailableInstallMethods(name: string): PackageManager[] {
  const tool = CLI_REGISTRY[name.toLowerCase()];
  if (!tool) return [];

  const methods: PackageManager[] = [];
  if (tool.installCommands.npm) methods.push('npm');
  if (tool.installCommands.yarn) methods.push('yarn');
  if (tool.installCommands.pnpm) methods.push('pnpm');
  if (tool.installCommands.brew) methods.push('brew');
  if (tool.installCommands.apt) methods.push('apt');
  if (tool.installCommands.choco) methods.push('choco');

  return methods;
}

/**
 * Validate if a CLI tool name is registered
 * @param name - The CLI tool identifier
 * @returns True if the tool is registered
 */
export function isValidCLITool(name: string): boolean {
  return name.toLowerCase() in CLI_REGISTRY;
}

/**
 * Get tools sorted by priority (API > CLI > Hybrid support)
 * @returns Sorted array of CLITools
 */
export function getToolsSortedByPriority(): CLITool[] {
  const priority = { api: 3, cli: 2, hybrid: 1 };

  return Object.values(CLI_REGISTRY).sort((a, b) => {
    const aMax = Math.max(...a.supportsModes.map((m) => priority[m]));
    const bMax = Math.max(...b.supportsModes.map((m) => priority[m]));
    return bMax - aMax;
  });
}

/**
 * Export registry as array for UI consumption
 * @returns Array of CLITool with all metadata
 */
export function exportRegistryForUI(): CLITool[] {
  return getAllCLITools().map((tool) => ({
    ...tool,
    // Ensure all fields are present for UI rendering
    capabilities: {
      streaming: tool.capabilities.streaming,
      toolCalling: tool.capabilities.toolCalling,
      vision: tool.capabilities.vision,
      audio: tool.capabilities.audio,
      customBaseUrl: tool.capabilities.customBaseUrl,
      localModels: tool.capabilities.localModels,
    },
  }));
}

// ============================================
// Default Export
// ============================================

export default CLI_REGISTRY;
