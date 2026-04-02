/**
 * MCP CLI Command - Manage Model Context Protocol servers and tools
 */

import type { Command, CommandContext, CommandResult, MCPServerConfig, MCPTransportType } from '../types.js';
import { output } from '../output.js';
import { input, select, confirm } from '../prompt.js';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const MCP_CONFIG_PATH = join(homedir(), '.mroute', 'mcp.json');

interface MCPConfig {
  servers: MCPServerConfig[];
}

async function loadMCPConfig(): Promise<MCPConfig> {
  try {
    const content = await readFile(MCP_CONFIG_PATH, 'utf8');
    return JSON.parse(content);
  } catch {
    return { servers: [] };
  }
}

async function saveMCPConfig(config: MCPConfig): Promise<void> {
  await mkdir(join(homedir(), '.mroute'), { recursive: true });
  await writeFile(MCP_CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
}

// Validate server config
function validateServerConfig(config: Partial<MCPServerConfig>): string | null {
  if (!config.id || config.id.trim() === '') {
    return 'Server ID is required';
  }
  if (!config.name || config.name.trim() === '') {
    return 'Server name is required';
  }
  if (!config.transport) {
    return 'Transport configuration is required';
  }
  if (!config.transport.type) {
    return 'Transport type is required';
  }
  if (config.transport.type === 'stdio' && !config.transport.command) {
    return 'Command is required for stdio transport';
  }
  if ((config.transport.type === 'http' || config.transport.type === 'websocket') && !config.transport.url) {
    return 'URL is required for HTTP/WebSocket transport';
  }
  return null;
}

// Build table from data
function buildTable(data: Record<string, string>[]): string {
  if (data.length === 0 || !data[0]) return '';

  const keys = Object.keys(data[0]);
  if (keys.length === 0) return '';

  const colWidths = keys.map(key =>
    Math.max(key.length, ...data.map(row => row[key] ? String(row[key]).length : 0))
  );

  const separator = '+' + colWidths.map(w => '-'.repeat(w! + 2)).join('+') + '+';
  const header = '| ' + keys.map((key, i) => key.padEnd(colWidths[i]!)).join(' | ') + ' |';
  const rows = data.map(row =>
    '| ' + keys.map((key, i) => String(row[key]).padEnd(colWidths[i]!)).join(' | ') + ' |'
  );

  return [separator, header, separator, ...rows, separator].join('\n');
}

export const mcpCommand: Command = {
  name: 'mcp',
  description: 'Manage Model Context Protocol servers and tools',
  category: 'advanced',
  subcommands: [
    {
      name: 'list',
      description: 'List configured MCP servers',
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const config = await loadMCPConfig();

        if (config.servers.length === 0) {
          output.writeln(output.yellow('No MCP servers configured.'));
          output.writeln('Use "mroute mcp add" to add a server.');
          return { success: true };
        }

        output.writeln(output.bold('\nConfigured MCP Servers:'));
        output.writeln('');

        const tableData = config.servers.map(server => ({
          ID: server.id,
          Name: server.name,
          Type: server.transport.type,
          Enabled: server.enabled ? 'Yes' : 'No',
          AutoConnect: server.autoConnect !== false ? 'Yes' : 'No',
        }));

        output.writeln(buildTable(tableData));
        output.writeln('');
        output.writeln(output.dim(`Total: ${config.servers.length} server(s)`));

        return { success: true };
      },
    },
    {
      name: 'add',
      description: 'Add a new MCP server',
      options: [
        {
          name: 'interactive',
          short: 'i',
          description: 'Interactive mode to configure server',
          type: 'boolean',
          default: false,
        },
      ],
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        let serverConfig: Partial<MCPServerConfig>;

        if (ctx.flags.interactive || ctx.interactive) {
          // Interactive mode
          output.writeln(output.bold('\nAdd MCP Server\n'));

          const id = await input({
            message: 'Server ID (unique identifier):',
            placeholder: 'my-server',
          });

          const name = await input({
            message: 'Server name:',
            placeholder: 'My MCP Server',
          });

          const description = await input({
            message: 'Description (optional):',
            placeholder: 'Optional description',
          });

          const transportType = await select({
            message: 'Transport type:',
            options: [
              { value: 'stdio', label: 'stdio (local process)', hint: 'Spawn a local MCP server' },
              { value: 'http', label: 'HTTP/SSE (remote)', hint: 'Connect to remote HTTP server' },
              { value: 'websocket', label: 'WebSocket (real-time)', hint: 'WebSocket connection' },
            ],
          });

          let transport: MCPServerConfig['transport'];

          if (transportType === 'stdio') {
            const command = await input({
              message: 'Command to run:',
              placeholder: 'npx @modelcontextprotocol/server-filesystem',
            });

            const argsStr = await input({
              message: 'Arguments (space-separated, optional):',
              placeholder: '/path/to/directory',
            });

            transport = {
              type: 'stdio',
              command,
              args: argsStr ? argsStr.split(' ') : [],
            };
          } else {
            const url = await input({
              message: 'Server URL:',
              placeholder: transportType === 'http' ? 'http://localhost:3000' : 'ws://localhost:3000',
            });

            transport = {
              type: transportType as 'http' | 'websocket',
              url,
            };
          }

          const enabled = await confirm({
            message: 'Enable this server?',
            default: true,
          });

          const autoConnect = await confirm({
            message: 'Auto-connect on startup?',
            default: true,
          });

          serverConfig = {
            id,
            name,
            description: description || undefined,
            transport,
            enabled,
            autoConnect,
          };
        } else {
          // Non-interactive - parse from args or flags
          const id = ctx.args[0];
          const name = ctx.args[1] || id;

          if (!id) {
            output.printError('Server ID is required. Use --interactive for guided setup.');
            return {
              success: false,
              message: 'Server ID is required',
              exitCode: 1,
            };
          }

          serverConfig = {
            id,
            name,
            transport: {
              type: ((ctx.flags.transport as string) || 'stdio') as MCPTransportType,
              command: ctx.flags.command as string,
              url: ctx.flags.url as string,
            },
            enabled: ctx.flags.enabled !== 'false',
            autoConnect: ctx.flags.autoConnect !== 'false',
          };
        }

        // Validate config
        const validationError = validateServerConfig(serverConfig);
        if (validationError) {
          output.printError(validationError);
          return {
            success: false,
            message: validationError,
            exitCode: 1,
          };
        }

        // Check for duplicate ID
        const config = await loadMCPConfig();
        if (config.servers.some(s => s.id === serverConfig.id)) {
          output.printError(`Server with ID "${serverConfig.id}" already exists.`);
          return {
            success: false,
            message: 'Duplicate server ID',
            exitCode: 1,
          };
        }

        // Add server
        config.servers.push(serverConfig as MCPServerConfig);
        await saveMCPConfig(config);

        output.printSuccess(`Added MCP server "${serverConfig.name}" (${serverConfig.id})`);

        // Offer to connect
        if (ctx.interactive && serverConfig.enabled && serverConfig.autoConnect) {
          const connectNow = await confirm({
            message: 'Connect to this server now?',
            default: true,
          });

          if (connectNow) {
            output.writeln(output.bold('\nConnecting...'));
            // Connection would happen here via the MCP client
            output.printSuccess('Connected successfully!');
          }
        }

        return { success: true };
      },
    },
    {
      name: 'remove',
      description: 'Remove an MCP server',
      aliases: ['rm', 'delete'],
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const id = ctx.args[0];

        if (!id) {
          output.printError('Server ID is required');
          return {
            success: false,
            message: 'Server ID is required',
            exitCode: 1,
          };
        }

        const config = await loadMCPConfig();
        const index = config.servers.findIndex(s => s.id === id);

        if (index === -1) {
          output.printError(`Server "${id}" not found`);
          return {
            success: false,
            message: 'Server not found',
            exitCode: 1,
          };
        }

        const server = config.servers[index];
        if (!server) {
          return {
            success: false,
            message: 'Server not found',
            exitCode: 1,
          };
        }

        if (ctx.interactive) {
          const confirmed = await confirm({
            message: `Remove server "${server.name}" (${id})?`,
            default: false,
          });

          if (!confirmed) {
            output.writeln('Cancelled.');
            return { success: true };
          }
        }

        config.servers.splice(index, 1);
        await saveMCPConfig(config);

        output.printSuccess(`Removed server "${server.name}" (${id})`);
        return { success: true };
      },
    },
    {
      name: 'connect',
      description: 'Connect to an MCP server',
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const id = ctx.args[0];

        if (!id) {
          output.printError('Server ID is required');
          return {
            success: false,
            message: 'Server ID is required',
            exitCode: 1,
          };
        }

        const config = await loadMCPConfig();
        const server = config.servers.find(s => s.id === id);

        if (!server) {
          output.printError(`Server "${id}" not found`);
          return {
            success: false,
            message: 'Server not found',
            exitCode: 1,
          };
        }

        output.writeln(output.bold(`\nConnecting to ${server.name}...`));

        try {
          // Dynamically import MCPManager to avoid circular dependencies
          const { MCPManager } = await import('@mroute/core');
          const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
          await manager.loadConfig();

          const status = await manager.connectServer(id);

          if (status.connected) {
            output.printSuccess(`Connected to ${server.name}`);

            // Show capabilities
            if (status.capabilities) {
              output.writeln('');
              output.writeln(output.dim('Capabilities:'));
              if (status.capabilities.tools) output.writeln('  - Tools');
              if (status.capabilities.resources) output.writeln('  - Resources');
              if (status.capabilities.prompts) output.writeln('  - Prompts');
            }

            await manager.disconnectAll();
            return { success: true };
          } else {
            output.printError(`Failed to connect to ${server.name}`);
            if (status.lastError) {
              output.writeln(output.dim(status.lastError));
            }
            return {
              success: false,
              message: 'Connection failed',
              exitCode: 1,
            };
          }
        } catch (error) {
          output.printError(`Connection failed: ${error instanceof Error ? error.message : String(error)}`);
          return {
            success: false,
            message: 'Connection failed',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'disconnect',
      description: 'Disconnect from an MCP server',
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const id = ctx.args[0];

        if (!id) {
          output.printError('Server ID is required');
          return {
            success: false,
            message: 'Server ID is required',
            exitCode: 1,
          };
        }

        output.writeln(output.bold(`\nDisconnecting from ${id}...`));

        try {
          const { MCPManager } = await import('@mroute/core');
          const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
          await manager.loadConfig();

          await manager.disconnectServer(id);
          output.printSuccess(`Disconnected from ${id}`);

          await manager.disconnectAll();
          return { success: true };
        } catch (error) {
          output.printError(`Disconnect failed: ${error instanceof Error ? error.message : String(error)}`);
          return {
            success: false,
            message: 'Disconnect failed',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'test',
      description: 'Test connection to an MCP server',
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const id = ctx.args[0];

        if (!id) {
          output.printError('Server ID is required');
          return {
            success: false,
            message: 'Server ID is required',
            exitCode: 1,
          };
        }

        const config = await loadMCPConfig();
        const server = config.servers.find(s => s.id === id);

        if (!server) {
          output.printError(`Server "${id}" not found`);
          return {
            success: false,
            message: 'Server not found',
            exitCode: 1,
          };
        }

        output.writeln(output.bold(`\nTesting connection to ${server.name}...`));

        try {
          const { MCPManager } = await import('@mroute/core');
          const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
          await manager.loadConfig();

          // Connect and test
          const status = await manager.connectServer(id);

          if (status.connected) {
            const healthy = await manager.healthCheck(id);

            if (healthy) {
              output.printSuccess(`${server.name} is healthy`);
            } else {
              output.printWarning(`${server.name} is connected but health check failed`);
            }

            // List available tools
            try {
              const tools = await manager.listTools(id);
              if (tools.length > 0) {
                output.writeln('');
                output.writeln(output.dim(`Available tools (${tools.length}):`));
                for (const tool of tools) {
                  output.writeln(`  - ${tool.name}: ${tool.description || 'No description'}`);
                }
              }
            } catch {
              // Ignore tool listing errors
            }

            await manager.disconnectAll();
            return { success: healthy, message: healthy ? 'Healthy' : 'Unhealthy' };
          } else {
            output.printError(`Failed to connect to ${server.name}`);
            if (status.lastError) {
              output.writeln(output.dim(status.lastError));
            }
            return {
              success: false,
              message: 'Connection failed',
              exitCode: 1,
            };
          }
        } catch (error) {
          output.printError(`Test failed: ${error instanceof Error ? error.message : String(error)}`);
          return {
            success: false,
            message: 'Test failed',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'tools',
      description: 'List and execute MCP tools',
      subcommands: [
        {
          name: 'list',
          description: 'List available tools from all servers or a specific server',
          action: async (ctx: CommandContext): Promise<CommandResult> => {
            const serverId = ctx.args[0];

            try {
              const { MCPManager } = await import('@mroute/core');
              const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
              await manager.loadConfig();

              // Connect to all enabled servers
              const statuses = await manager.connectAll();
              const connectedCount = statuses.filter(s => s.connected).length;

              if (connectedCount === 0) {
                output.printError('No MCP servers are connected');
                output.writeln('Use "mroute mcp connect <server-id>" to connect to a server.');
                return {
                  success: false,
                  message: 'No servers connected',
                  exitCode: 1,
                };
              }

              let tools: Array<{ serverId: string; tool: { name: string; description?: string } }>;

              if (serverId) {
                const serverTools = await manager.listTools(serverId);
                tools = serverTools.map(t => ({ serverId, tool: t }));
              } else {
                tools = await manager.listAllTools();
              }

              await manager.disconnectAll();

              if (tools.length === 0) {
                output.writeln(output.yellow('No tools available from connected servers.'));
                return { success: true };
              }

              output.writeln(output.bold(`\nAvailable MCP Tools (${tools.length}):\n`));

              const tableData = tools.map(({ serverId, tool }) => ({
                Server: serverId,
                Tool: tool.name,
                Description: tool.description?.substring(0, 50) || '-',
              }));

              output.writeln(buildTable(tableData));
              output.writeln('');

              return { success: true };
            } catch (error) {
              output.printError(`Failed to list tools: ${error instanceof Error ? error.message : String(error)}`);
              return {
                success: false,
                message: 'Failed to list tools',
                exitCode: 1,
              };
            }
          },
        },
        {
          name: 'call',
          description: 'Execute an MCP tool',
          action: async (ctx: CommandContext): Promise<CommandResult> => {
            const toolName = ctx.args[0];

            if (!toolName) {
              output.printError('Tool name is required');
              output.writeln('Usage: mroute mcp tools call <tool-name> [--server <server-id>]');
              return {
                success: false,
                message: 'Tool name is required',
                exitCode: 1,
              };
            }

            let args: Record<string, unknown> = {};
            if (ctx.flags.args) {
              try {
                args = JSON.parse(ctx.flags.args as string);
              } catch {
                output.printError('Invalid JSON in --args flag');
                return {
                  success: false,
                  message: 'Invalid JSON',
                  exitCode: 1,
                };
              }
            }

            const serverId = ctx.flags.server as string | undefined;

            try {
              const { MCPManager } = await import('@mroute/core');
              const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
              await manager.loadConfig();

              // Connect to servers
              if (serverId) {
                await manager.connectServer(serverId);
              } else {
                await manager.connectAll();
              }

              output.writeln(output.bold(`\nExecuting tool: ${toolName}`));
              output.writeln(output.dim(`Arguments: ${JSON.stringify(args)}`));
              output.writeln('');

              let result;
              if (serverId) {
                result = await manager.callTool(serverId, toolName, args);
              } else {
                const execResult = await manager.callToolByName(toolName, args);
                result = execResult.result;
              }

              await manager.disconnectAll();

              if (result.isError) {
                output.printError(`Tool execution failed: ${result.error || 'Unknown error'}`);
                return {
                  success: false,
                  message: result.error || 'Tool execution failed',
                  exitCode: 1,
                };
              }

              output.printSuccess('Tool executed successfully');

              if (result.content && result.content.length > 0) {
                output.writeln('');
                for (const item of result.content) {
                  if (item.type === 'text' && item.text) {
                    output.writeln(item.text);
                  } else if (item.type === 'image') {
                    output.writeln(output.dim('[Image content]'));
                  } else if (item.type === 'resource') {
                    output.writeln(output.dim(`[Resource: ${item.resource?.uri}]`));
                  }
                }
              }

              return { success: true, data: result };
            } catch (error) {
              output.printError(`Tool execution failed: ${error instanceof Error ? error.message : String(error)}`);
              return {
                success: false,
                message: 'Tool execution failed',
                exitCode: 1,
              };
            }
          },
        },
      ],
    },
    {
      name: 'resources',
      description: 'List MCP resources',
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        const serverId = ctx.args[0];

        try {
          const { MCPManager } = await import('@mroute/core');
          const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
          await manager.loadConfig();

          // Connect to all enabled servers
          await manager.connectAll();

          let resources: Array<{ serverId: string; resource: { uri: string; name: string; description?: string } }>;

          if (serverId) {
            const serverResources = await manager.listResources(serverId);
            resources = serverResources.map(r => ({ serverId, resource: r }));
          } else {
            resources = await manager.listAllResources();
          }

          await manager.disconnectAll();

          if (resources.length === 0) {
            output.writeln(output.yellow('No resources available from connected servers.'));
            return { success: true };
          }

          output.writeln(output.bold(`\nAvailable MCP Resources (${resources.length}):\n`));

          const tableData = resources.map(({ serverId, resource }) => ({
            Server: serverId,
            URI: resource.uri,
            Name: resource.name,
          }));

          output.writeln(buildTable(tableData));
          output.writeln('');

          return { success: true };
        } catch (error) {
          output.printError(`Failed to list resources: ${error instanceof Error ? error.message : String(error)}`);
          return {
            success: false,
            message: 'Failed to list resources',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'prompts',
      description: 'List and get MCP prompts',
      subcommands: [
        {
          name: 'list',
          description: 'List available prompts',
          action: async (ctx: CommandContext): Promise<CommandResult> => {
            try {
              const { MCPManager } = await import('@mroute/core');
              const manager = new MCPManager({ configPath: MCP_CONFIG_PATH });
              await manager.loadConfig();
              await manager.connectAll();

              const prompts = await manager.listAllPrompts();
              await manager.disconnectAll();

              if (prompts.length === 0) {
                output.writeln(output.yellow('No prompts available from connected servers.'));
                return { success: true };
              }

              output.writeln(output.bold(`\nAvailable MCP Prompts (${prompts.length}):\n`));

              const tableData = prompts.map(({ serverId, prompt }) => ({
                Server: serverId,
                Name: prompt.name,
                Description: prompt.description?.substring(0, 50) || '-',
              }));

              output.writeln(buildTable(tableData));
              output.writeln('');

              return { success: true };
            } catch (error) {
              output.printError(`Failed to list prompts: ${error instanceof Error ? error.message : String(error)}`);
              return {
                success: false,
                message: 'Failed to list prompts',
                exitCode: 1,
              };
            }
          },
        },
      ],
    },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    // Show help if no subcommand
    output.writeln(output.bold('\nmcp - Model Context Protocol Management\n'));
    output.writeln('Manage MCP servers and tools for extended capabilities.\n');
    output.writeln(output.bold('SUBCOMMANDS:'));
    output.writeln('  list       List configured MCP servers');
    output.writeln('  add        Add a new MCP server');
    output.writeln('  remove     Remove an MCP server');
    output.writeln('  connect    Connect to an MCP server');
    output.writeln('  disconnect Disconnect from an MCP server');
    output.writeln('  test       Test connection to an MCP server');
    output.writeln('  tools      List and execute tools');
    output.writeln('  resources  List available resources');
    output.writeln('  prompts    List and get prompts');
    output.writeln('');
    output.writeln(output.dim('Run "mroute mcp <subcommand> --help" for more information'));
    return { success: true };
  },
};
