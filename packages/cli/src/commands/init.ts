/**
 * mRoute CLI - Init Command
 * Project initialization with wizard support
 */

import { access, mkdir, readdir, writeFile, readFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { homedir } from 'node:os';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { select, multiSelect, confirm, input, password, number } from '../prompt.js';
import { starterTemplates } from '../templates.js';

// Init options interface
interface InitOptions {
  targetDir: string;
  force: boolean;
  template: 'node' | 'python' | 'mcp' | 'custom';
  provider: string;
  providers: string[];
  features: string[];
  enableHooks: boolean;
  enableIntelligence: boolean;
  enableMemory: boolean;
  enableWorkflows: boolean;
  apiKeys: Record<string, string>;
  configFormat: 'json' | 'yaml' | 'toml';
}

const DEFAULT_INIT_OPTIONS: InitOptions = {
  targetDir: '.',
  force: false,
  template: 'node',
  provider: 'anthropic',
  providers: ['anthropic'],
  features: ['core'],
  enableHooks: true,
  enableIntelligence: true,
  enableMemory: true,
  enableWorkflows: false,
  apiKeys: {},
  configFormat: 'json',
};

// Check if directory exists and is initialized
async function checkInitialization(targetDir: string): Promise<{
  exists: boolean;
  isEmpty: boolean;
  hasMroute: boolean;
}> {
  try {
    await access(targetDir);
    const entries = await readdir(targetDir);
    const hasConfig = entries.some(e =>
      e.startsWith('.mroute') ||
      e === 'mroute.config.json' ||
      e === 'mroute.config.yaml' ||
      e === 'mroute.config.toml'
    );
    return {
      exists: true,
      isEmpty: entries.length === 0,
      hasMroute: hasConfig,
    };
  } catch {
    return { exists: false, isEmpty: true, hasMroute: false };
  }
}

// Generate configuration file
async function generateConfig(options: InitOptions, targetDir: string): Promise<void> {
  const configDir = join(targetDir, '.mroute');
  await mkdir(configDir, { recursive: true });

  const config = {
    version: '1.0.0',
    projectRoot: targetDir,
    providers: options.providers.map(name => ({
      name,
      enabled: true,
      priority: name === options.provider ? 1 : 2,
      apiKey: name in options.apiKeys ? `env:${name.toUpperCase()}_API_KEY` : undefined,
    })),
    agents: {
      defaultType: 'coder',
      autoSpawn: false,
      maxConcurrent: 5,
      timeout: 30000,
    },
    memory: {
      backend: 'hybrid',
      persistPath: './.mroute/memory',
      cacheSize: 1000,
      enableVectorSearch: options.enableMemory,
      vectorDimension: 384,
    },
    hooks: {
      enabled: options.enableHooks,
      autoExecute: true,
      hooks: [],
      intelligence: {
        enabled: options.enableIntelligence,
        learningRate: 0.01,
        patternRetention: 100,
        autoOptimize: true,
      },
    },
    cli: {
      colorOutput: true,
      interactive: true,
      verbosity: 'normal',
      outputFormat: 'text',
      progressStyle: 'spinner',
    },
  };

  let configContent: string;
  let configFilename: string;

  switch (options.configFormat) {
    case 'yaml':
      // Simple YAML generation
      configContent = generateYaml(config);
      configFilename = 'config.yaml';
      break;
    case 'toml':
      configContent = generateToml(config);
      configFilename = 'config.toml';
      break;
    default:
      configContent = JSON.stringify(config, null, 2);
      configFilename = 'config.json';
  }

  await writeFile(join(configDir, configFilename), configContent + '\n', 'utf8');

  // Create environment file template
  const envTemplate = options.providers.map(p =>
    `${p.toUpperCase()}_API_KEY=${options.apiKeys[p] || ''}`
  ).join('\n');

  await writeFile(join(targetDir, '.env.example'), envTemplate + '\n', 'utf8');
}

// Simple YAML generator
function generateYaml(obj: unknown, indent = 0): string {
  if (obj === null || obj === undefined) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj === 'number') return String(obj);
  if (typeof obj === 'boolean') return String(obj);
  if (Array.isArray(obj)) {
    return obj.map(item => '  '.repeat(indent) + '- ' + generateYaml(item, indent + 1)).join('\n');
  }
  if (typeof obj === 'object') {
    return Object.entries(obj).map(([key, value]) => {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return '  '.repeat(indent) + key + ':\n' + generateYaml(value, indent + 1);
      }
      return '  '.repeat(indent) + key + ': ' + generateYaml(value, indent);
    }).join('\n');
  }
  return String(obj);
}

// Simple TOML generator
function generateToml(obj: Record<string, unknown>, prefix = ''): string {
  const sections: string[] = [];
  const simple: Record<string, string> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (Array.isArray(value)) {
      sections.push(`${key} = ${JSON.stringify(value)}`);
    } else if (typeof value === 'object' && value !== null) {
      sections.push(`[${prefix ? prefix + '.' + key : key}]`);
      sections.push(generateToml(value as Record<string, unknown>, prefix ? prefix + '.' + key : key));
    } else {
      simple[key] = JSON.stringify(value);
    }
  }

  const simpleLines = Object.entries(simple).map(([k, v]) => `${k} = ${v}`);
  return [...simpleLines, ...sections].join('\n');
}

// Wizard subcommand
async function wizardAction(ctx: CommandContext): Promise<CommandResult> {
  output.writeln();
  output.writeln(output.bold('mRoute Initialization Wizard'));
  output.writeln(output.dim('Answer questions to configure your project'));
  output.writeln();

  const options: InitOptions = { ...DEFAULT_INIT_OPTIONS, targetDir: ctx.cwd };

  try {
    // 1. Project type selection
    const template = await select<'node' | 'python' | 'mcp' | 'custom'>({
      message: 'Select project type:',
      options: [
        { value: 'node', label: 'Node.js', hint: 'TypeScript/JavaScript project' },
        { value: 'python', label: 'Python', hint: 'Python project with async support' },
        { value: 'mcp', label: 'MCP Server', hint: 'Model Context Protocol server' },
        { value: 'custom', label: 'Custom', hint: 'Configure everything manually' },
      ],
    });
    options.template = template;

    // 2. Provider selection
    if (template === 'custom') {
      const providers = await multiSelect({
        message: 'Select LLM providers:',
        options: [
          { value: 'anthropic', label: 'Anthropic (Claude)', selected: true },
          { value: 'openai', label: 'OpenAI (GPT)', selected: true },
          { value: 'ollama', label: 'Ollama (Local)', selected: false },
        ],
      });
      options.providers = providers.length > 0 ? providers : ['anthropic'];

      const primaryProvider = await select({
        message: 'Select primary provider:',
        options: options.providers.map(p => ({
          value: p,
          label: p.charAt(0).toUpperCase() + p.slice(1),
        })),
      });
      options.provider = primaryProvider;
    } else {
      options.providers = ['anthropic'];
      options.provider = 'anthropic';
    }

    // 3. API keys (for selected providers)
    for (const provider of options.providers) {
      if (provider !== 'ollama') {
        const key = await password({
          message: `Enter ${provider} API key (optional, can set later):`,
        });
        if (key) {
          options.apiKeys[provider] = key;
        }
      }
    }

    // 4. Features selection
    if (template === 'custom') {
      const features = await multiSelect({
        message: 'Select features to enable:',
        options: [
          { value: 'hooks', label: 'Hooks System', hint: 'Lifecycle hooks and learning', selected: true },
          { value: 'intelligence', label: 'Intelligence', hint: 'Pattern learning and optimization', selected: true },
          { value: 'memory', label: 'Memory', hint: 'Persistent memory with vector search', selected: true },
          { value: 'workflows', label: 'Workflows', hint: 'Automated workflow execution', selected: false },
        ],
      });
      options.features = features;
      options.enableHooks = features.includes('hooks');
      options.enableIntelligence = features.includes('intelligence');
      options.enableMemory = features.includes('memory');
      options.enableWorkflows = features.includes('workflows');
    }

    // 5. Configuration format
    const format = await select<'json' | 'yaml' | 'toml'>({
      message: 'Select configuration format:',
      options: [
        { value: 'json', label: 'JSON', hint: 'Standard JSON format' },
        { value: 'yaml', label: 'YAML', hint: 'Human-readable format' },
        { value: 'toml', label: 'TOML', hint: 'Simple config format' },
      ],
    });
    options.configFormat = format;

    // 6. Confirm initialization
    output.writeln();
    output.printBox([
      `Project type: ${output.highlight(template)}`,
      `Providers: ${options.providers.join(', ')}`,
      `Primary: ${options.provider}`,
      `Features: ${options.features.join(', ')}`,
      `Config: ${format}`,
    ].join('\n'), 'Configuration Summary');

    const proceed = await confirm({
      message: 'Proceed with initialization?',
      default: true,
    });

    if (!proceed) {
      return { success: true, message: 'Initialization cancelled' };
    }

    // Execute initialization
    return executeInit(options);
  } catch (error) {
    output.printError(`Wizard failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// Execute initialization
async function executeInit(options: InitOptions): Promise<CommandResult> {
  const spinner = output.createSpinner({ text: 'Initializing mRoute project...' });
  spinner.start();

  try {
    // Check existing initialization
    const status = await checkInitialization(options.targetDir);

    if (status.hasMroute && !options.force) {
      spinner.fail('mRoute is already initialized');
      output.printInfo('Use --force to reinitialize');
      return { success: false, exitCode: 1, message: 'Already initialized' };
    }

    // Create directories
    const dirs = [
      join(options.targetDir, '.mroute'),
      join(options.targetDir, '.mroute', 'memory'),
      join(options.targetDir, '.mroute', 'workflows'),
      join(options.targetDir, '.mroute', 'hooks'),
    ];

    for (const dir of dirs) {
      await mkdir(dir, { recursive: true });
    }

    // Generate configuration
    await generateConfig(options, options.targetDir);

    // Generate starter template if not custom
    if (options.template !== 'custom' && options.template in starterTemplates) {
      const template = starterTemplates[options.template as keyof typeof starterTemplates];
      for (const [filePath, contents] of Object.entries(template.files)) {
        const fullPath = join(options.targetDir, filePath);
        await mkdir(dirname(fullPath), { recursive: true });
        await writeFile(fullPath, contents, 'utf8');
      }
    }

    // Generate hooks configuration if enabled
    if (options.enableHooks) {
      await generateHooksConfig(options);
    }

    // Generate workflows if enabled
    if (options.enableWorkflows) {
      await generateDefaultWorkflows(options);
    }

    spinner.succeed('mRoute project initialized successfully!');
    output.writeln();

    // Summary
    const summary = [
      `Directories: ${dirs.length} created`,
      `Config: .mroute/config.${options.configFormat}`,
      options.enableHooks ? 'Hooks: enabled' : '',
      options.enableIntelligence ? 'Intelligence: enabled' : '',
      options.enableMemory ? 'Memory: enabled' : '',
      options.enableWorkflows ? 'Workflows: enabled' : '',
    ].filter(Boolean);

    output.printBox(summary.join('\n'), 'Summary');
    output.writeln();

    // Next steps
    output.writeln(output.bold('Next steps:'));
    output.printList([
      `Review ${output.highlight('.mroute/config.' + options.configFormat)}`,
      options.apiKeys.anthropic || options.apiKeys.openai
        ? 'API keys saved to .env.example (copy to .env)'
        : `Set API keys: ${output.highlight('mroute config set-apikey <provider>')}`,
      `Run ${output.highlight('mroute doctor')} to verify setup`,
      `Run ${output.highlight('mroute hooks intelligence --status')} to check AI features`,
    ]);

    return { success: true, data: options };
  } catch (error) {
    spinner.fail('Initialization failed');
    output.printError(`${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// Generate hooks configuration
async function generateHooksConfig(options: InitOptions): Promise<void> {
  const hooksDir = join(options.targetDir, '.mroute', 'hooks');

  const hookConfig = {
    version: '1.0.0',
    hooks: [
      {
        name: 'pre-command',
        event: 'command:start',
        enabled: true,
        priority: 1,
      },
      {
        name: 'post-command',
        event: 'command:end',
        enabled: true,
        priority: 1,
      },
      {
        name: 'pre-task',
        event: 'task:start',
        enabled: true,
        priority: 1,
      },
      {
        name: 'post-task',
        event: 'task:end',
        enabled: true,
        priority: 1,
      },
    ],
    intelligence: options.enableIntelligence ? {
      enabled: true,
      learningRate: 0.01,
      autoOptimize: true,
    } : undefined,
  };

  await writeFile(
    join(hooksDir, 'config.json'),
    JSON.stringify(hookConfig, null, 2) + '\n',
    'utf8'
  );
}

// Generate default workflows
async function generateDefaultWorkflows(options: InitOptions): Promise<void> {
  const workflowsDir = join(options.targetDir, '.mroute', 'workflows');

  const defaultWorkflow = {
    id: 'default',
    name: 'Default Workflow',
    description: 'A starter workflow for common tasks',
    version: '1.0.0',
    steps: [
      {
        id: 'init',
        name: 'Initialize',
        type: 'command',
        command: 'echo',
        args: ['Starting workflow...'],
      },
      {
        id: 'process',
        name: 'Process',
        type: 'command',
        command: 'echo',
        args: ['Processing...'],
      },
    ],
  };

  await writeFile(
    join(workflowsDir, 'default.json'),
    JSON.stringify(defaultWorkflow, null, 2) + '\n',
    'utf8'
  );
}

// Main init action
async function initAction(ctx: CommandContext): Promise<CommandResult> {
  const force = ctx.flags.force as boolean;
  const template = (ctx.flags.template as string) || 'node';
  const wizard = ctx.flags.wizard as boolean;

  // Check for wizard mode
  if (wizard) {
    return wizardAction(ctx);
  }

  // Use flags to create options
  const options: InitOptions = {
    ...DEFAULT_INIT_OPTIONS,
    targetDir: ctx.args[0] || ctx.cwd,
    force,
    template: template as InitOptions['template'],
  };

  // Validate template
  if (!['node', 'python', 'mcp', 'custom'].includes(template)) {
    output.printError(`Invalid template: ${template}`);
    output.printInfo('Valid templates: node, python, mcp, custom');
    return { success: false, exitCode: 1 };
  }

  return executeInit(options);
}

// Init command definition
export const initCommand: Command = {
  name: 'init',
  description: 'Initialize mRoute project with optional wizard',
  category: 'core',
  options: [
    {
      name: 'force',
      short: 'f',
      description: 'Force reinitialization',
      type: 'boolean',
      default: false,
    },
    {
      name: 'template',
      short: 't',
      description: 'Project template (node, python, mcp, custom)',
      type: 'string',
      default: 'node',
      choices: ['node', 'python', 'mcp', 'custom'],
    },
    {
      name: 'wizard',
      short: 'w',
      description: 'Launch interactive setup wizard',
      type: 'boolean',
      default: false,
    },
    {
      name: 'provider',
      short: 'p',
      description: 'Primary LLM provider',
      type: 'string',
      default: 'anthropic',
    },
    {
      name: 'no-hooks',
      description: 'Disable hooks system',
      type: 'boolean',
      default: false,
    },
    {
      name: 'no-intelligence',
      description: 'Disable intelligence features',
      type: 'boolean',
      default: false,
    },
  ],
  subcommands: [
    {
      name: 'wizard',
      description: 'Interactive setup wizard',
      action: wizardAction,
    },
  ],
  examples: [
    {
      command: 'mroute init',
      description: 'Initialize with default Node.js template',
    },
    {
      command: 'mroute init --wizard',
      description: 'Launch interactive wizard',
    },
    {
      command: 'mroute init --template python',
      description: 'Initialize with Python template',
    },
    {
      command: 'mroute init my-project --force',
      description: 'Initialize into my-project directory',
    },
  ],
  action: initAction,
};
