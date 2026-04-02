/**
 * mRoute CLI - Argument Parser
 * Parses command line arguments and flags
 */

import type { Command, ParsedFlags, CommandOption } from './types.js';

export interface ParseResult {
  command: string[];
  flags: ParsedFlags;
  positional: string[];
}

export class CommandParser {
  private commands = new Map<string, Command>();
  private globalOptions: CommandOption[] = [
    {
      name: 'help',
      short: 'h',
      description: 'Show help for the command',
      type: 'boolean',
    },
    {
      name: 'version',
      short: 'v',
      description: 'Show version number',
      type: 'boolean',
    },
    {
      name: 'verbose',
      short: 'V',
      description: 'Enable verbose output',
      type: 'boolean',
    },
    {
      name: 'quiet',
      short: 'q',
      description: 'Suppress non-error output',
      type: 'boolean',
    },
    {
      name: 'noColor',
      description: 'Disable colored output',
      type: 'boolean',
    },
    {
      name: 'json',
      description: 'Output in JSON format',
      type: 'boolean',
    },
    {
      name: 'config',
      description: 'Path to config file',
      type: 'string',
    },
  ];

  registerCommand(command: Command): void {
    this.commands.set(command.name, command);
    if (command.aliases) {
      for (const alias of command.aliases) {
        this.commands.set(alias, command);
      }
    }
  }

  getCommand(name: string): Command | undefined {
    return this.commands.get(name);
  }

  getGlobalOptions(): CommandOption[] {
    return this.globalOptions;
  }

  parse(args: string[]): ParseResult {
    const result: ParseResult = {
      command: [],
      flags: { _: [] },
      positional: [],
    };

    let i = 0;
    let commandResolved = false;

    while (i < args.length) {
      const arg = args[i]!; // Safe: guarded by loop condition

      // Handle flags
      if (arg.startsWith('--')) {
        const flagName = arg.slice(2);
        const equalIndex = flagName.indexOf('=');

        if (equalIndex > -1) {
          // --flag=value format
          const name = flagName.slice(0, equalIndex);
          const value = flagName.slice(equalIndex + 1);
          result.flags[name] = value;
        } else {
          // Check for boolean flag negation (--no-flag)
          if (flagName.startsWith('no-')) {
            result.flags[flagName.slice(3)] = false;
          } else {
            // Look ahead for value
            const nextArg = args[i + 1];
            if (nextArg && !nextArg.startsWith('-')) {
              result.flags[flagName] = nextArg;
              i++;
            } else {
              result.flags[flagName] = true;
            }
          }
        }
      } else if (arg.startsWith('-') && arg.length > 1) {
        // Short flags (-abc or -f value)
        const shortFlag = arg.slice(1);

        if (shortFlag.length === 1) {
          // Single short flag
          const option = this.globalOptions.find(o => o.short === shortFlag);
          if (option) {
            if (option.type === 'boolean') {
              result.flags[option.name] = true;
            } else {
              // Look ahead for value
              const nextArg = args[i + 1];
              if (nextArg && !nextArg.startsWith('-')) {
                result.flags[option.name] = nextArg;
                i++;
              } else {
                result.flags[option.name] = true;
              }
            }
          } else {
            // Unknown short flag, treat as boolean
            result.flags[shortFlag] = true;
          }
        } else {
          // Combined short flags (-abc = -a -b -c)
          for (const char of shortFlag) {
            const option = this.globalOptions.find(o => o.short === char);
            if (option && option.type === 'boolean') {
              result.flags[option.name] = true;
            }
          }
        }
      } else {
        // Positional argument
        if (!commandResolved && this.commands.has(arg)) {
          result.command.push(arg);
          commandResolved = true;
        } else {
          result.positional.push(arg);
        }
      }

      i++;
    }

    return result;
  }

  validateFlags(flags: ParsedFlags, command: Command): string[] {
    const errors: string[] = [];
    const allOptions = [
      ...this.globalOptions,
      ...(command.options || []),
    ];

    // Check for required options
    for (const option of allOptions) {
      if (option.required && !(option.name in flags)) {
        errors.push(`Missing required option: --${option.name}`);
      }
    }

    // Validate option values
    for (const [key, value] of Object.entries(flags)) {
      if (key === '_') continue;

      const option = allOptions.find(o => o.name === key);
      if (option) {
        // Type validation
        if (option.type === 'number' && typeof value === 'string') {
          const num = parseFloat(value);
          if (isNaN(num)) {
            errors.push(`Invalid number for --${key}: ${value}`);
          }
        }

        // Choices validation
        if (option.choices && typeof value === 'string') {
          if (!option.choices.includes(value)) {
            errors.push(`Invalid value for --${key}: ${value}. Must be one of: ${option.choices.join(', ')}`);
          }
        }

        // Custom validation
        if (option.validate && !option.validate(value)) {
          errors.push(`Invalid value for --${key}: ${value}`);
        }
      }
    }

    return errors;
  }

  suggestCommand(input: string): string | null {
    const commands = Array.from(this.commands.keys());

    // Find closest match using Levenshtein distance
    let closest = null;
    let minDistance = Infinity;

    for (const cmd of commands) {
      const distance = this.levenshteinDistance(input, cmd);
      if (distance < minDistance && distance <= 3) {
        minDistance = distance;
        closest = cmd;
      }
    }

    return closest;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];

    // Initialize matrix
    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0]![j] = j;
    }

    // Fill matrix
    for (let i = 1; i <= b.length; i++) {
      const row = matrix[i]!; // Safe: initialized above
      const prevRow = matrix[i - 1]!; // Safe: previous iteration created it

      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          row[j] = prevRow[j - 1]!; // Safe: all indices in valid range
        } else {
          const topLeft = prevRow[j - 1]!; // Safe: valid matrix position
          const left = row[j - 1]!; // Safe: we just set it in this loop
          const top = prevRow[j]!; // Safe: valid matrix position

          row[j] = Math.min(topLeft + 1, left + 1, top + 1);
        }
      }
    }

    return matrix[b.length]?.[a.length] ?? 0;
  }
}

// Global parser instance
export const commandParser = new CommandParser();
