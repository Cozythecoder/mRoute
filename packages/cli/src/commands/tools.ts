/**
 * mRoute CLI - Tools Command
 * Interactive tool selection and execution for the terminal
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { select, input, confirm, multiSelect } from '../prompt.js';

export const toolsCommand: Command = {
  name: 'tools',
  description: 'Browse and execute tools interactively',
  category: 'utility',
  aliases: ['tool'],
  examples: [
    {
      command: 'mroute tools',
      description: 'Open the interactive tool browser',
    },
    {
      command: 'mroute tool FileReadTool',
      description: 'Execute a specific tool directly',
    },
  ],
  options: [
    {
      name: 'list',
      short: 'l',
      description: 'List all available tools',
      type: 'boolean',
    },
    {
      name: 'category',
      short: 'c',
      description: 'Filter tools by category',
      type: 'string',
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output results as JSON',
      type: 'boolean',
    },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const { args, flags, interactive } = ctx;

    // Check if we should just list tools
    if (flags.list) {
      return listTools(flags.category as string | undefined, flags.json as boolean);
    }

    // If a specific tool is provided, execute it directly
    if (args.length > 0 && args[0]) {
      const toolName = args[0];
      return executeToolDirectly(toolName, args.slice(1));
    }

    // Interactive mode
    if (!interactive) {
      return listTools(undefined, flags.json as boolean);
    }

    return interactiveToolBrowser();
  },
};

/**
 * List all available tools
 */
async function listTools(
  category: string | undefined,
  json: boolean
): Promise<CommandResult> {
  try {
    // Dynamic import to avoid loading heavy modules unless needed
    const { ensureToolsRegistered, toolRegistry } = await import('@mroute/core/tools');
    ensureToolsRegistered();

    let definitions = toolRegistry.getAllDefinitions();

    // Filter by category if specified
    if (category) {
      definitions = definitions.filter(def => def.category === category);
    }

    if (json) {
      output.writeln(JSON.stringify(definitions, null, 2));
      return { success: true };
    }

    // Group by category
    const grouped = toolRegistry.getGroupedByCategory();

    output.writeln();
    output.writeln(output.bold('AVAILABLE TOOLS'));
    output.writeln();

    for (const [cat, tools] of Object.entries(grouped)) {
      if (category && cat !== category) continue;

      output.writeln(output.bold(`${cat.toUpperCase()}:`));

      for (const tool of tools) {
        const name = tool.name.padEnd(20);
        const approval = tool.requiresApproval ? output.error(' [approval]') : '';
        const dangerous = tool.dangerous ? output.error(' [DANGEROUS]') : '';

        output.writeln(`  ${output.highlight(name)} ${tool.description}${approval}${dangerous}`);

        if (tool.aliases && tool.aliases.length > 0) {
          output.writeln(`    ${output.dim(`aliases: ${tool.aliases.join(', ')}`)}`);
        }
      }

      output.writeln();
    }

    output.writeln(output.dim(`Total: ${definitions.length} tools`));
    output.writeln();
    output.writeln(output.dim('Run "mroute tools" for interactive mode'));

    return { success: true };
  } catch (error) {
    output.printError(`Failed to list tools: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

/**
 * Execute a tool directly with provided arguments
 */
async function executeToolDirectly(
  toolName: string,
  args: string[]
): Promise<CommandResult> {
  try {
    const { ensureToolsRegistered, toolRegistry, createToolExecutor, DEFAULT_PERMISSIONS } =
      await import('@mroute/core/tools');
    ensureToolsRegistered();

    const tool = toolRegistry.get(toolName);
    if (!tool) {
      output.printError(`Tool "${toolName}" not found`);
      return { success: false, exitCode: 1 };
    }

    // Parse arguments into input object
    let toolInput: Record<string, unknown> = {};

    // Simple key=value argument parsing
    for (const arg of args) {
      if (arg.includes('=')) {
        const parts = arg.split('=', 2);
        const key = parts[0];
        const value = parts[1];
        if (key !== undefined && value !== undefined) {
          // Try to parse as JSON, fallback to string
          try {
            toolInput[key] = JSON.parse(value);
          } catch {
            toolInput[key] = value;
          }
        }
      }
    }

    // If no arguments, try to parse as JSON from stdin or prompt
    if (Object.keys(toolInput).length === 0) {
      // Check if there's piped input
      if (!process.stdin.isTTY) {
        const chunks: Buffer[] = [];
        for await (const chunk of process.stdin) {
          chunks.push(chunk);
        }
        const stdin = Buffer.concat(chunks).toString();
        if (stdin.trim()) {
          try {
            toolInput = JSON.parse(stdin);
          } catch {
            toolInput = { value: stdin.trim() };
          }
        }
      }
    }

    // Validate input against schema
    const validation = tool.validate(toolInput);
    if (!validation.valid) {
      output.printError(`Invalid input: ${validation.errors?.join(', ')}`);

      // Show tool help
      output.writeln();
      output.writeln(output.bold('Tool Input Schema:'));
      const schema = tool.getInputSchema();
      output.writeln(output.dim(JSON.stringify(schema, null, 2)));

      return { success: false, exitCode: 1 };
    }

    // Check for approval
    if (tool.definition.requiresApproval) {
      const approved = await confirm({
        message: `This tool (${toolName}) requires approval. Do you want to proceed?`,
        default: false,
      });

      if (!approved) {
        output.writeln(output.dim('Cancelled by user'));
        return { success: false, exitCode: 1 };
      }
    }

    // Create executor and run
    output.writeln(output.dim(`Executing ${toolName}...`));

    const executor = createToolExecutor({
      workspaceRoot: process.cwd(),
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileWrite: true,
        fileEdit: true,
      },
      onProgress: (toolName, progress) => {
        if (progress.percent !== undefined) {
          output.write(`\r${output.dim(`${progress.stage}: ${progress.message} (${progress.percent}%)`)}`);
        }
      },
    });

    const result = await executor.execute(toolName, toolInput);

    output.writeln(); // New line after progress

    if (result.success) {
      output.writeln(output.success('Tool executed successfully'));

      if (result.result) {
        output.writeln();
        output.writeln(JSON.stringify(result.result, null, 2));
      }

      return { success: true, data: result.result };
    } else {
      output.printError(result.error?.message || 'Tool execution failed');
      return { success: false, exitCode: 1, data: result.error };
    }
  } catch (error) {
    output.printError(`Failed to execute tool: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

/**
 * Interactive tool browser
 */
async function interactiveToolBrowser(): Promise<CommandResult> {
  try {
    const { ensureToolsRegistered, toolRegistry } = await import('@mroute/core/tools');
    ensureToolsRegistered();

    // Get category selection
    const categories = toolRegistry.getCategories();
    const categoryChoices = [
      { value: 'all', label: 'All Categories' },
      ...categories.map(cat => ({
        value: cat,
        label: cat.charAt(0).toUpperCase() + cat.slice(1),
      })),
    ];

    const selectedCategory = await select({
      message: 'Select a category:',
      options: categoryChoices,
    });

    if (!selectedCategory) {
      return { success: true };
    }

    // Get tools in category
    let tools = selectedCategory === 'all'
      ? toolRegistry.getAllDefinitions()
      : toolRegistry.getByCategory(selectedCategory as any);

    // Filter out deprecated tools
    tools = tools.filter(t => !t.deprecated);

    // Create tool choices
    const toolChoices = tools.map(tool => ({
      value: tool.name,
      label: `${tool.name.padEnd(20)} - ${tool.description.substring(0, 50)}${
        tool.description.length > 50 ? '...' : ''
      }${tool.requiresApproval ? ' [approval]' : ''}`,
    }));

    if (toolChoices.length === 0) {
      output.printError('No tools available in this category');
      return { success: false, exitCode: 1 };
    }

    const selectedTool = await select({
      message: 'Select a tool to execute:',
      options: toolChoices,
    });

    if (!selectedTool) {
      return { success: true };
    }

    // Execute the selected tool interactively
    return await executeToolInteractively(selectedTool);
  } catch (error) {
    if (error instanceof Error && error.message.includes('User force closed')) {
      return { success: true };
    }
    output.printError(`Interactive mode failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

/**
 * Execute a tool with interactive input prompts
 */
async function executeToolInteractively(toolName: string): Promise<CommandResult> {
  try {
    const { ensureToolsRegistered, toolRegistry, createToolExecutor, DEFAULT_PERMISSIONS } =
      await import('@mroute/core/tools');
    ensureToolsRegistered();

    const tool = toolRegistry.get(toolName);
    if (!tool) {
      output.printError(`Tool "${toolName}" not found`);
      return { success: false, exitCode: 1 };
    }

    output.writeln();
    output.writeln(output.bold(tool.definition.name));
    output.writeln(tool.definition.description);

    if (tool.definition.aliases && tool.definition.aliases.length > 0) {
      output.writeln(output.dim(`Aliases: ${tool.definition.aliases.join(', ')}`));
    }

    if (tool.definition.dangerous) {
      output.writeln(output.error('WARNING: This is a dangerous tool that can modify files'));
    }

    output.writeln();

    // Parse schema and prompt for each field
    const schema = tool.getInputSchema() as any;
    const toolInput: Record<string, unknown> = {};

    if (schema._def?.typeName === 'ZodObject') {
      const shape = schema._def.shape();

      for (const [fieldName, fieldSchema] of Object.entries(shape)) {
        const fieldDef = (fieldSchema as any)._def;
        const description = fieldDef?.description || fieldName;
        const isOptional = fieldDef?.typeName === 'ZodOptional' || fieldDef?.typeName === 'ZodDefault';

        let value: unknown;

        switch (fieldDef?.typeName) {
          case 'ZodString':
          case 'ZodOptional': {
            // Check for email format
            const hasEmailCheck = fieldDef.checks?.some((c: any) => c.kind === 'email');
            const hasUrlCheck = fieldDef.checks?.some((c: any) => c.kind === 'url');

            const placeholder = hasEmailCheck
              ? 'email@example.com'
              : hasUrlCheck
              ? 'https://example.com'
              : '';

            value = await input({
              message: `${description}${isOptional ? '' : ' *'}:`,
              placeholder,
            });
            break;
          }

          case 'ZodNumber':
          case 'ZodDefault': {
            const numStr = await input({
              message: `${description}${isOptional ? '' : ' *'}:`,
              placeholder: fieldDef.defaultValue !== undefined ? String(fieldDef.defaultValue()) : '0',
            });
            value = numStr ? parseFloat(numStr) : fieldDef.defaultValue?.();
            break;
          }

          case 'ZodBoolean': {
            value = await confirm({
              message: `${description}?`,
              default: false,
            });
            break;
          }

          case 'ZodArray': {
            const items: string[] = [];
            let addMore = true;

            while (addMore) {
              const item = await input({
                message: `${description} item ${items.length + 1} (leave empty to finish):`,
              });

              if (!item) {
                addMore = false;
              } else {
                items.push(item);
              }
            }

            value = items;
            break;
          }

          case 'ZodEnum': {
            const options = fieldDef.values.map((v: string) => ({
              value: v,
              label: v,
            }));

            value = await select({
              message: `${description}${isOptional ? '' : ' *'}:`,
              options,
            });
            break;
          }

          default:
            // For complex types, prompt for JSON
            const jsonStr = await input({
              message: `${description} (JSON)${isOptional ? '' : ' *'}:`,
              placeholder: '{}',
            });

            if (jsonStr) {
              try {
                value = JSON.parse(jsonStr);
              } catch {
                output.printError('Invalid JSON, using as string');
                value = jsonStr;
              }
            }
        }

        // Only set value if provided or field is required
        if (value !== undefined && value !== '') {
          toolInput[fieldName] = value;
        } else if (!isOptional) {
          output.printError(`${fieldName} is required`);
          return { success: false, exitCode: 1 };
        }
      }
    } else {
      // Simple schema - prompt for raw value
      const value = await input({
        message: 'Input value:',
      });
      toolInput.value = value;
    }

    // Confirm before executing dangerous tools
    if (tool.definition.requiresApproval || tool.definition.dangerous) {
      output.writeln();
      output.writeln(output.bold('Input preview:'));
      output.writeln(JSON.stringify(toolInput, null, 2));
      output.writeln();

      const confirmed = await confirm({
        message: `Execute ${toolName}?`,
        default: false,
      });

      if (!confirmed) {
        output.writeln(output.dim('Cancelled by user'));
        return { success: true };
      }
    }

    // Execute the tool
    output.writeln();
    output.writeln(output.dim('Executing...'));

    const executor = createToolExecutor({
      workspaceRoot: process.cwd(),
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileWrite: true,
        fileEdit: true,
      },
      onProgress: (name, progress) => {
        output.writeln(output.dim(`  [${progress.stage}] ${progress.message}`));
      },
    });

    const result = await executor.execute(toolName, toolInput);

    // Display result
    output.writeln();

    if (result.success) {
      output.writeln(output.success('Success!'));

      if (result.result) {
        output.writeln();
        output.writeln(output.bold('Result:'));
        output.writeln(JSON.stringify(result.result, null, 2));
      }

      output.writeln();
      output.writeln(output.dim(`Execution time: ${result.executionTime}ms`));

      return { success: true, data: result.result };
    } else {
      output.writeln(output.error('Failed!'));

      if (result.error) {
        output.writeln();
        output.writeln(output.bold('Error:'));
        output.writeln(result.error.message);

        if (result.error.details) {
          output.writeln();
          output.writeln(output.dim(JSON.stringify(result.error.details, null, 2)));
        }
      }

      return { success: false, exitCode: 1 };
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('User force closed')) {
      return { success: true };
    }
    output.printError(`Tool execution failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}
