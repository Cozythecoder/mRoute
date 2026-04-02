/**
 * mRoute CLI - Main Entry Point
 * Comprehensive CLI with wizard, hooks, and workflows
 *
 * Created with inspiration from ruflo/claude-flow CLI patterns
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Command, CommandContext, CommandResult, CLIConfig, CLIError } from './types.js';
import { CommandParser, commandParser } from './parser.js';
import { OutputFormatter, output } from './output.js';
import {
  initCommand,
  agentCommand,
  hooksCommand,
  workflowCommand,
  configCommand,
  statusCommand,
  memoryCommand,
  providersCommand,
  doctorCommand,
  skillsCommand,
  sessionCommand,
  historyCommand,
  tasksCommand,
  compactCommand,
  summaryCommand,
  webCommand,
  contextCommand,
  branchCommand,
  resumeCommand,
  agentsCommand,
  costCommand,
  helpCommand,
  clearCommand,
  exitCommand,
  permissionsCommand,
  fileCommand,
  searchCommand,
  bridgeCommand,
  toolsCommand,
  reviewCommand,
  ultrareviewCommand,
  prCommentsCommand,
  subscribePrCommand,
  migrationsCommand,
  voiceCommand,
} from './commands/index.js';

// Read version from package.json
function getPackageVersion(): string {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    const pkgPath = join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return pkg.version || '0.1.0';
  } catch {
    return '0.1.0';
  }
}

export const VERSION = getPackageVersion();

export interface CLIOptions {
  name?: string;
  description?: string;
  version?: string;
  interactive?: boolean;
}

/**
 * mRoute CLI Application
 */
export class CLI {
  private name: string;
  private description: string;
  private version: string;
  private parser: CommandParser;
  private interactive: boolean;

  // All available commands
  private commands: Command[] = [
    initCommand,
    agentCommand,
    hooksCommand,
    workflowCommand,
    configCommand,
    statusCommand,
    memoryCommand,
    providersCommand,
    doctorCommand,
    skillsCommand,
    sessionCommand,
    historyCommand,
    tasksCommand,
    compactCommand,
    summaryCommand,
    webCommand,
    // Migration command
    migrationsCommand,
    // Review and PR commands
    reviewCommand,
    ultrareviewCommand,
    prCommentsCommand,
    subscribePrCommand,
    // Slash command equivalents
    contextCommand,
    branchCommand,
    resumeCommand,
    agentsCommand,
    costCommand,
    helpCommand,
    clearCommand,
    exitCommand,
    permissionsCommand,
    fileCommand,
    searchCommand,
    toolsCommand,
    voiceCommand,
  ];

  constructor(options: CLIOptions = {}) {
    this.name = options.name || 'mroute';
    this.description = options.description || 'mRoute - Multi-provider LLM routing with AI orchestration';
    this.version = options.version || VERSION;
    this.parser = commandParser;
    this.interactive = options.interactive ?? process.stdin.isTTY ?? false;

    // Register all commands
    for (const cmd of this.commands) {
      this.parser.registerCommand(cmd);
    }
  }

  /**
   * Run the CLI with given arguments
   */
  async run(args: string[] = process.argv.slice(2)): Promise<void> {
    try {
      // Parse arguments
      const parseResult = this.parser.parse(args);
      const { command: commandPath, flags, positional } = parseResult;

      // Handle global flags
      if (flags.version || flags.v) {
        this.showVersion();
        return;
      }

      if (flags.noColor) {
        output.setColorEnabled(false);
      }

      // Set verbosity level
      if (flags.quiet) {
        output.setVerbosity('quiet');
      } else if (flags.verbose) {
        output.setVerbosity('debug');
      }

      // Debug output
      if (output.isDebug()) {
        output.printDebug(`Command: ${commandPath.join(' ') || '(none)'}`);
        output.printDebug(`Positional: [${positional.join(', ')}]`);
        output.printDebug(`Flags: ${JSON.stringify(flags)}`);
      }

      // Handle lazy-loaded commands
      if (commandPath.length === 0 && positional.length > 0 && !positional[0]?.startsWith('-')) {
        const potentialCommand = positional[0];
        if (potentialCommand && this.findCommand(potentialCommand)) {
          commandPath.push(potentialCommand);
          positional.shift();
        }
      }

      // No command - show help
      if (commandPath.length === 0 || flags.help || flags.h) {
        if (commandPath.length > 0) {
          await this.showCommandHelp(commandPath[0]!);
        } else if (positional.length > 0 && !positional[0]?.startsWith('-')) {
          // Unknown command - suggest correction
          const attemptedCommand = positional[0];
          if (attemptedCommand) {
            output.printError(`Unknown command: ${attemptedCommand}`);
            const suggestion = this.parser.suggestCommand(attemptedCommand);
            if (suggestion) {
              output.writeln(`  Did you mean: ${output.highlight(suggestion)}?`);
            }
          }
          process.exit(1);
        } else {
          this.showHelp();
        }
        return;
      }

      // Find command
      const commandName = commandPath[0]!;
      const command = this.findCommand(commandName);

      if (!command) {
        output.printError(`Unknown command: ${commandName}`);
        const suggestion = this.parser.suggestCommand(commandName);
        if (suggestion) {
          output.writeln(`  Did you mean: ${output.highlight(suggestion)}?`);
        }
        process.exit(1);
      }

      // Handle subcommands
      let targetCommand = command;
      let subcommandArgs = positional;

      if (commandPath.length > 1 && command.subcommands) {
        const subcommandName = commandPath[1]!;
        const subcommand = command.subcommands.find(
          sc => sc.name === subcommandName || sc.aliases?.includes(subcommandName)
        );

        if (subcommand) {
          targetCommand = subcommand;
          subcommandArgs = positional;

          // Check for nested subcommand
          if (commandPath.length > 2 && subcommand.subcommands) {
            const nestedName = commandPath[2]!;
            const nestedSubcommand = subcommand.subcommands.find(
              sc => sc.name === nestedName || sc.aliases?.includes(nestedName)
            );
            if (nestedSubcommand) {
              targetCommand = nestedSubcommand;
            }
          }
        }
      } else if (positional.length > 0 && command.subcommands) {
        // Check if first positional is a subcommand
        const subcommandName = positional[0]!;
        const subcommand = command.subcommands.find(
          sc => sc.name === subcommandName || sc.aliases?.includes(subcommandName)
        );

        if (subcommand) {
          targetCommand = subcommand;
          subcommandArgs = positional.slice(1);

          // Check for nested subcommand
          if (subcommandArgs.length > 0 && subcommand.subcommands) {
            const nestedName = subcommandArgs[0]!;
            const nestedSubcommand = subcommand.subcommands.find(
              sc => sc.name === nestedName || sc.aliases?.includes(nestedName)
            );
            if (nestedSubcommand) {
              targetCommand = nestedSubcommand;
              subcommandArgs = subcommandArgs.slice(1);
            }
          }
        }
      }

      // Validate flags
      const validationErrors = this.parser.validateFlags(flags, targetCommand);
      if (validationErrors.length > 0) {
        for (const error of validationErrors) {
          output.printError(error);
        }
        process.exit(1);
      }

      // Build context
      const ctx: CommandContext = {
        args: subcommandArgs,
        flags,
        config: await this.loadConfig() as CLIConfig | undefined,
        cwd: process.cwd(),
        interactive: this.interactive && !flags.quiet,
      };

      // Execute command
      if (targetCommand.action) {
        const startTime = Date.now();
        const result = await targetCommand.action(ctx);

        if (output.isDebug()) {
          output.printDebug(`Completed in ${Date.now() - startTime}ms`);
        }

        if (result && !result.success) {
          process.exit(result.exitCode || 1);
        }
      } else {
        this.showCommandHelp(commandName);
      }
    } catch (error) {
      this.handleError(error as Error);
    }
  }

  /**
   * Find command by name
   */
  private findCommand(name: string): Command | undefined {
    return this.commands.find(
      cmd => cmd.name === name || cmd.aliases?.includes(name)
    );
  }

  /**
   * Show main help
   */
  private showHelp(): void {
    output.writeln();
    output.writeln(output.bold(`${this.name} v${this.version}`));
    output.writeln(output.dim(this.description));
    output.writeln();

    output.writeln(output.bold('USAGE:'));
    output.writeln(`  ${this.name} <command> [subcommand] [options]`);
    output.writeln();

    // Group commands by category
    const categories = {
      core: 'CORE COMMANDS',
      agent: 'AGENT COMMANDS',
      hooks: 'HOOKS COMMANDS',
      workflow: 'WORKFLOW COMMANDS',
      config: 'CONFIGURATION',
      memory: 'MEMORY COMMANDS',
      utility: 'UTILITY COMMANDS',
    };

    for (const [category, title] of Object.entries(categories)) {
      const cmds = this.commands.filter(c => c.category === category && !c.hidden);
      if (cmds.length > 0) {
        output.writeln(output.bold(title + ':'));
        for (const cmd of cmds) {
          const name = cmd.name.padEnd(12);
          output.writeln(`  ${output.highlight(name)} ${cmd.description}`);
        }
        output.writeln();
      }
    }

    output.writeln(output.bold('GLOBAL OPTIONS:'));
    const globalOpts = this.parser.getGlobalOptions();
    for (const opt of globalOpts) {
      const flags = opt.short ? `-${opt.short}, --${opt.name}` : `    --${opt.name}`;
      output.writeln(`  ${flags.padEnd(25)} ${opt.description}`);
    }
    output.writeln();

    output.writeln(output.bold('EXAMPLES:'));
    output.writeln(`  ${this.name} init --wizard              # Interactive setup`);
    output.writeln(`  ${this.name} hooks intelligence --status  # Check AI features`);
    output.writeln(`  ${this.name} workflow run default       # Run default workflow`);
    output.writeln(`  ${this.name} doctor                     # Health check`);
    output.writeln();

    output.writeln(output.dim(`Run "${this.name} <command> --help" for command help`));
    output.writeln();
  }

  /**
   * Show command-specific help
   */
  private showCommandHelp(commandName: string): void {
    const command = this.findCommand(commandName);

    if (!command) {
      output.printError(`Unknown command: ${commandName}`);
      return;
    }

    output.writeln();
    output.writeln(output.bold(`${this.name} ${command.name}`));
    output.writeln(command.description);
    output.writeln();

    if (command.aliases && command.aliases.length > 0) {
      output.writeln(output.bold('ALIASES:'));
      output.writeln(`  ${command.aliases.join(', ')}`);
      output.writeln();
    }

    // Subcommands
    if (command.subcommands && command.subcommands.length > 0) {
      output.writeln(output.bold('SUBCOMMANDS:'));
      for (const sub of command.subcommands) {
        if (sub.hidden) continue;
        const name = sub.name.padEnd(15);
        const aliases = sub.aliases ? output.dim(` (${sub.aliases.join(', ')})`) : '';
        output.writeln(`  ${output.highlight(name)} ${sub.description}${aliases}`);

        // Show nested subcommands
        if (sub.subcommands) {
          for (const nested of sub.subcommands) {
            if (nested.hidden) continue;
            const nestedName = `  ${nested.name}`.padEnd(15);
            output.writeln(`    ${output.highlight(nestedName)} ${nested.description}`);
          }
        }
      }
      output.writeln();
    }

    // Options
    if (command.options && command.options.length > 0) {
      output.writeln(output.bold('OPTIONS:'));
      for (const opt of command.options) {
        const flags = opt.short ? `-${opt.short}, --${opt.name}` : `    --${opt.name}`;
        const required = opt.required ? output.error(' (required)') : '';
        const defaultVal = opt.default !== undefined ? output.dim(` [default: ${opt.default}]`) : '';
        output.writeln(`  ${flags.padEnd(25)} ${opt.description}${required}${defaultVal}`);
      }
      output.writeln();
    }

    // Examples
    if (command.examples && command.examples.length > 0) {
      output.writeln(output.bold('EXAMPLES:'));
      for (const example of command.examples) {
        output.writeln(`  ${output.dim('$')} ${example.command}`);
        output.writeln(`    ${output.dim(example.description)}`);
      }
      output.writeln();
    }
  }

  /**
   * Show version
   */
  private showVersion(): void {
    output.writeln(`${this.name} v${this.version}`);
  }

  /**
   * Load configuration
   */
  private async loadConfig(): Promise<CLIConfig | undefined> {
    try {
      // Try to load from .mroute/config.json
      const { readFile } = await import('node:fs/promises');
      const content = await readFile(join(process.cwd(), '.mroute', 'config.json'), 'utf8');
      return JSON.parse(content);
    } catch {
      return undefined;
    }
  }

  /**
   * Handle errors
   */
  private handleError(error: Error): void {
    if ('code' in error) {
      const cliError = error as CLIError;
      output.printError(cliError.message);

      if (cliError.details) {
        output.writeln(output.dim(JSON.stringify(cliError.details, null, 2)));
      }

      process.exit(cliError.exitCode);
    } else {
      output.printError(error.message);

      if (process.env.DEBUG) {
        output.writeln();
        output.writeln(output.dim(error.stack || ''));
      }

      process.exit(1);
    }
  }
}

// =============================================================================
// Module Exports
// =============================================================================

// Types
export * from './types.js';

// Parser
export { CommandParser, commandParser } from './parser.js';

// Output
export { OutputFormatter, output, Spinner, Progress } from './output.js';

// Prompt
export { select, multiSelect, confirm, input, number, password } from './prompt.js';

// Skills
export {
  skillRegistry,
  initializeSkills,
  loadBundledSkills,
  loadProjectSkills,
  loadUserSkills,
  parseSkillArgs,
  validateSkillArgs,
  executeSkill,
  getSkillCategoryDisplayNames,
  getSkillSourceDisplayNames,
} from './skills.js';

// Settings
export {
  SettingsManager,
  getSettingsManager,
  setSettingsManager,
  loadSettings,
  saveSettings,
  getSettingsPath,
  DEFAULT_SETTINGS,
  SETTINGS_SCHEMA,
  SETTING_CATEGORIES,
  type Settings,
  type SettingCategory,
  type SettingType,
  type SettingSchema,
  type GeneralSettings,
  type ModelSettings,
  type ProvidersSettings,
  type PermissionSettings,
  type MCPSettings,
  type SkillSettings,
  type ShortcutsSettings,
  type NotificationSettings,
} from './settings/index.js';

// Commands
export * from './commands/index.js';

// Auth utilities
export {
  loadCredentials,
  saveCredentials,
  storeSession,
} from './commands/auth.js';

// Migration startup check
export {
  checkMigrationsOnStartup,
  getPendingMigrationCount,
  runStartupMigrationCheck,
} from './migration-startup.js';

// Default export
export default CLI;
