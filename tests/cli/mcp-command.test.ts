/**
 * MCP CLI Command Tests
 * Tests for the mcp CLI command and subcommands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { CommandContext, CommandResult, MCPServerConfig } from '@mroute/cli';

// Mock dependencies
const mockOutput = {
  writeln: vi.fn(),
  printSuccess: vi.fn(),
  printError: vi.fn(),
  printWarning: vi.fn(),
  bold: vi.fn((s: string) => s),
  dim: vi.fn((s: string) => s),
  yellow: vi.fn((s: string) => s),
};

const mockInput = vi.fn();
const mockSelect = vi.fn();
const mockConfirm = vi.fn();

const mockMCPManager = {
  registerServer: vi.fn(),
  unregisterServer: vi.fn(),
  listServers: vi.fn(),
  getServerConfig: vi.fn(),
  connectServer: vi.fn(),
  disconnectServer: vi.fn(),
  disconnectAll: vi.fn(),
  healthCheck: vi.fn(),
  listTools: vi.fn(),
  listAllTools: vi.fn(),
  callTool: vi.fn(),
  callToolByName: vi.fn(),
  listResources: vi.fn(),
  listAllResources: vi.fn(),
  listPrompts: vi.fn(),
  listAllPrompts: vi.fn(),
  loadConfig: vi.fn(),
  saveConfig: vi.fn(),
  connectAll: vi.fn(),
};

vi.mock('@mroute/cli', () => ({
  output: mockOutput,
  input: mockInput,
  select: mockSelect,
  confirm: mockConfirm,
}));

vi.mock('@mroute/core', () => ({
  MCPManager: vi.fn(() => mockMCPManager),
}));

vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  mkdir: vi.fn(),
}));

describe('MCP CLI Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===== MCP LIST COMMAND =====

  describe('mcp list', () => {
    it('should list configured MCP servers', async () => {
      const mockServers: MCPServerConfig[] = [
        {
          id: 'server-1',
          name: 'Server One',
          transport: { type: 'stdio', command: 'node', args: ['server1.js'] },
          enabled: true,
          autoConnect: true,
        },
        {
          id: 'server-2',
          name: 'Server Two',
          transport: { type: 'http', url: 'http://localhost:3000' },
          enabled: false,
          autoConnect: false,
        },
      ];

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: mockServers }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const listSubcommand = mcpCommand.subcommands?.find(s => s.name === 'list');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await listSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalled();
    });

    it('should show message when no servers configured', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const listSubcommand = mcpCommand.subcommands?.find(s => s.name === 'list');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await listSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.yellow).toHaveBeenCalledWith('No MCP servers configured.');
    });
  });

  // ===== MCP ADD COMMAND =====

  describe('mcp add', () => {
    it('should add server in interactive mode', async () => {
      mockInput
        .mockResolvedValueOnce('new-server') // id
        .mockResolvedValueOnce('New Server') // name
        .mockResolvedValueOnce('Test description'); // description

      mockSelect.mockResolvedValueOnce('stdio'); // transport type

      mockInput
        .mockResolvedValueOnce('node') // command
        .mockResolvedValueOnce('server.js /tmp'); // args

      mockConfirm
        .mockResolvedValueOnce(true) // enabled
        .mockResolvedValueOnce(true); // autoConnect

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      const mockWriteFile = vi.fn().mockResolvedValue(undefined);
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: mockWriteFile,
        mkdir: vi.fn().mockResolvedValue(undefined),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      const ctx: CommandContext = {
        args: [],
        flags: { interactive: true },
        interactive: true,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockWriteFile).toHaveBeenCalled();
    });

    it('should add server with command line arguments', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      const mockWriteFile = vi.fn().mockResolvedValue(undefined);
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: mockWriteFile,
        mkdir: vi.fn().mockResolvedValue(undefined),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      const ctx: CommandContext = {
        args: ['my-server', 'My Server'],
        flags: {
          transport: 'stdio',
          command: 'node',
          enabled: 'true',
          autoConnect: 'true',
        },
        interactive: false,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printSuccess).toHaveBeenCalledWith(expect.stringContaining('my-server'));
    });

    it('should reject duplicate server id', async () => {
      const existingServers = {
        servers: [
          { id: 'existing-server', name: 'Existing', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      const ctx: CommandContext = {
        args: ['existing-server'],
        flags: {
          transport: 'stdio',
          command: 'node',
        },
        interactive: false,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
      expect(mockOutput.printError).toHaveBeenCalledWith(expect.stringContaining('already exists'));
    });

    it('should validate server configuration', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      // Missing required fields
      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
    });

    it('should require command for stdio transport', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      const ctx: CommandContext = {
        args: ['stdio-server'],
        flags: {
          transport: 'stdio',
          // Missing command
        },
        interactive: false,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(mockOutput.printError).toHaveBeenCalledWith(expect.stringContaining('Command is required'));
    });

    it('should require URL for HTTP/WebSocket transport', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const addSubcommand = mcpCommand.subcommands?.find(s => s.name === 'add');

      const ctx: CommandContext = {
        args: ['http-server'],
        flags: {
          transport: 'http',
          // Missing URL
        },
        interactive: false,
        config: {},
      };

      const result = await addSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(mockOutput.printError).toHaveBeenCalledWith(expect.stringContaining('URL is required'));
    });
  });

  // ===== MCP REMOVE COMMAND =====

  describe('mcp remove', () => {
    it('should remove server by id', async () => {
      const existingServers = {
        servers: [
          { id: 'remove-me', name: 'Remove Me', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      const mockWriteFile = vi.fn().mockResolvedValue(undefined);
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: mockWriteFile,
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const removeSubcommand = mcpCommand.subcommands?.find(s => s.name === 'remove');

      const ctx: CommandContext = {
        args: ['remove-me'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await removeSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printSuccess).toHaveBeenCalledWith(expect.stringContaining('remove-me'));
    });

    it('should confirm before removing in interactive mode', async () => {
      const existingServers = {
        servers: [
          { id: 'confirm-remove', name: 'Confirm Remove', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockConfirm.mockResolvedValueOnce(true);

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const removeSubcommand = mcpCommand.subcommands?.find(s => s.name === 'remove');

      const ctx: CommandContext = {
        args: ['confirm-remove'],
        flags: {},
        interactive: true,
        config: {},
      };

      const result = await removeSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockConfirm).toHaveBeenCalled();
    });

    it('should cancel removal if not confirmed', async () => {
      const existingServers = {
        servers: [
          { id: 'keep-me', name: 'Keep Me', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockConfirm.mockResolvedValueOnce(false);

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const removeSubcommand = mcpCommand.subcommands?.find(s => s.name === 'remove');

      const ctx: CommandContext = {
        args: ['keep-me'],
        flags: {},
        interactive: true,
        config: {},
      };

      const result = await removeSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith('Cancelled.');
    });

    it('should error for non-existent server', async () => {
      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify({ servers: [] }));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const removeSubcommand = mcpCommand.subcommands?.find(s => s.name === 'remove');

      const ctx: CommandContext = {
        args: ['nonexistent'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await removeSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
      expect(mockOutput.printError).toHaveBeenCalledWith(expect.stringContaining('not found'));
    });

    it('should require server id', async () => {
      const { mcpCommand } = await import('@mroute/cli');
      const removeSubcommand = mcpCommand.subcommands?.find(s => s.name === 'remove');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await removeSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
    });
  });

  // ===== MCP CONNECT COMMAND =====

  describe('mcp connect', () => {
    it('should connect to server', async () => {
      const existingServers = {
        servers: [
          { id: 'connect-me', name: 'Connect Me', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'connect-me',
        connected: true,
        healthy: true,
        capabilities: { tools: true, resources: true },
      });

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const connectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'connect');

      const ctx: CommandContext = {
        args: ['connect-me'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await connectSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printSuccess).toHaveBeenCalledWith(expect.stringContaining('Connect Me'));
    });

    it('should show capabilities on successful connect', async () => {
      const existingServers = {
        servers: [
          { id: 'capable-server', name: 'Capable Server', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'capable-server',
        connected: true,
        healthy: true,
        capabilities: { tools: true, resources: true, prompts: true },
      });

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const connectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'connect');

      const ctx: CommandContext = {
        args: ['capable-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      await connectSubcommand?.action(ctx);

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Capabilities'));
    });

    it('should handle connection failure', async () => {
      const existingServers = {
        servers: [
          { id: 'fail-server', name: 'Fail Server', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'fail-server',
        connected: false,
        healthy: false,
        lastError: 'Connection refused',
      });

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const connectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'connect');

      const ctx: CommandContext = {
        args: ['fail-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await connectSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
    });

    it('should require server id', async () => {
      const { mcpCommand } = await import('@mroute/cli');
      const connectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'connect');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await connectSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
    });
  });

  // ===== MCP DISCONNECT COMMAND =====

  describe('mcp disconnect', () => {
    it('should disconnect from server', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.disconnectServer.mockResolvedValue(undefined);

      const { mcpCommand } = await import('@mroute/cli');
      const disconnectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'disconnect');

      const ctx: CommandContext = {
        args: ['disconnect-me'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await disconnectSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printSuccess).toHaveBeenCalled();
    });

    it('should require server id', async () => {
      const { mcpCommand } = await import('@mroute/cli');
      const disconnectSubcommand = mcpCommand.subcommands?.find(s => s.name === 'disconnect');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await disconnectSubcommand?.action(ctx);

      expect(result?.success).toBe(false);
      expect(result?.exitCode).toBe(1);
    });
  });

  // ===== MCP TEST COMMAND =====

  describe('mcp test', () => {
    it('should test server connection and report healthy', async () => {
      const existingServers = {
        servers: [
          { id: 'healthy-server', name: 'Healthy Server', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'healthy-server',
        connected: true,
        healthy: true,
      });
      mockMCPManager.healthCheck.mockResolvedValue(true);
      mockMCPManager.listTools.mockResolvedValue([
        { name: 'tool1', description: 'Tool 1' },
        { name: 'tool2', description: 'Tool 2' },
      ]);

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const testSubcommand = mcpCommand.subcommands?.find(s => s.name === 'test');

      const ctx: CommandContext = {
        args: ['healthy-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await testSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printSuccess).toHaveBeenCalledWith(expect.stringContaining('healthy'));
    });

    it('should test server and report unhealthy', async () => {
      const existingServers = {
        servers: [
          { id: 'unhealthy-server', name: 'Unhealthy Server', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'unhealthy-server',
        connected: true,
        healthy: false,
      });
      mockMCPManager.healthCheck.mockResolvedValue(false);

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const testSubcommand = mcpCommand.subcommands?.find(s => s.name === 'test');

      const ctx: CommandContext = {
        args: ['unhealthy-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await testSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.printWarning).toHaveBeenCalled();
    });

    it('should list available tools after successful test', async () => {
      const existingServers = {
        servers: [
          { id: 'tools-server', name: 'Tools Server', transport: { type: 'stdio', command: 'node' } },
        ],
      };

      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'tools-server',
        connected: true,
        healthy: true,
      });
      mockMCPManager.healthCheck.mockResolvedValue(true);
      mockMCPManager.listTools.mockResolvedValue([
        { name: 'read_file', description: 'Read a file' },
        { name: 'write_file', description: 'Write to a file' },
      ]);

      const mockReadFile = vi.fn().mockResolvedValue(JSON.stringify(existingServers));
      vi.doMock('node:fs/promises', () => ({
        readFile: mockReadFile,
        writeFile: vi.fn(),
        mkdir: vi.fn(),
      }));

      const { mcpCommand } = await import('@mroute/cli');
      const testSubcommand = mcpCommand.subcommands?.find(s => s.name === 'test');

      const ctx: CommandContext = {
        args: ['tools-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      await testSubcommand?.action(ctx);

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('read_file'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('write_file'));
    });
  });

  // ===== MCP TOOLS COMMAND =====

  describe('mcp tools', () => {
    describe('mcp tools list', () => {
      it('should list all tools from all servers', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectAll.mockResolvedValue([
          { id: 'server-1', connected: true },
          { id: 'server-2', connected: true },
        ]);
        mockMCPManager.listAllTools.mockResolvedValue([
          { serverId: 'server-1', tool: { name: 'tool1', description: 'Tool 1' } },
          { serverId: 'server-2', tool: { name: 'tool2', description: 'Tool 2' } },
        ]);

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const listSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'list');

        const ctx: CommandContext = {
          args: [],
          flags: {},
          interactive: false,
          config: {},
        };

        const result = await listSubcommand?.action(ctx);

        expect(result?.success).toBe(true);
        expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Available MCP Tools'));
      });

      it('should list tools from specific server', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectAll.mockResolvedValue([
          { id: 'specific-server', connected: true },
        ]);
        mockMCPManager.listTools.mockResolvedValue([
          { name: 'tool1', description: 'Tool 1' },
          { name: 'tool2', description: 'Tool 2' },
        ]);

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const listSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'list');

        const ctx: CommandContext = {
          args: ['specific-server'],
          flags: {},
          interactive: false,
          config: {},
        };

        const result = await listSubcommand?.action(ctx);

        expect(result?.success).toBe(true);
        expect(mockMCPManager.listTools).toHaveBeenCalledWith('specific-server');
      });

      it('should error if no servers connected', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectAll.mockResolvedValue([]);

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const listSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'list');

        const ctx: CommandContext = {
          args: [],
          flags: {},
          interactive: false,
          config: {},
        };

        const result = await listSubcommand?.action(ctx);

        expect(result?.success).toBe(false);
        expect(result?.exitCode).toBe(1);
      });
    });

    describe('mcp tools call', () => {
      it('should execute tool by name', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectAll.mockResolvedValue([{ id: 'server-1', connected: true }]);
        mockMCPManager.callToolByName.mockResolvedValue({
          serverId: 'server-1',
          result: {
            content: [{ type: 'text', text: 'Tool executed' }],
            isError: false,
          },
        });

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const callSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'call');

        const ctx: CommandContext = {
          args: ['read_file'],
          flags: { args: '{"path": "/test.txt"}' },
          interactive: false,
          config: {},
        };

        const result = await callSubcommand?.action(ctx);

        expect(result?.success).toBe(true);
        expect(mockOutput.printSuccess).toHaveBeenCalledWith('Tool executed successfully');
      });

      it('should execute tool on specific server', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectServer.mockResolvedValue({ id: 'specific-server', connected: true });
        mockMCPManager.callTool.mockResolvedValue({
          content: [{ type: 'text', text: 'Tool executed' }],
          isError: false,
        });

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const callSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'call');

        const ctx: CommandContext = {
          args: ['read_file'],
          flags: {
            server: 'specific-server',
            args: '{"path": "/test.txt"}',
          },
          interactive: false,
          config: {},
        };

        const result = await callSubcommand?.action(ctx);

        expect(result?.success).toBe(true);
        expect(mockMCPManager.connectServer).toHaveBeenCalledWith('specific-server');
        expect(mockMCPManager.callTool).toHaveBeenCalledWith('specific-server', 'read_file', { path: '/test.txt' });
      });

      it('should handle tool execution errors', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);
        mockMCPManager.connectAll.mockResolvedValue([{ id: 'server-1', connected: true }]);
        mockMCPManager.callToolByName.mockResolvedValue({
          serverId: 'server-1',
          result: {
            content: [{ type: 'text', text: 'Error occurred' }],
            isError: true,
            error: 'Tool failed',
          },
        });

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const callSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'call');

        const ctx: CommandContext = {
          args: ['failing_tool'],
          flags: {},
          interactive: false,
          config: {},
        };

        const result = await callSubcommand?.action(ctx);

        expect(result?.success).toBe(false);
        expect(result?.exitCode).toBe(1);
        expect(mockOutput.printError).toHaveBeenCalledWith(expect.stringContaining('failed'));
      });

      it('should require tool name', async () => {
        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const callSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'call');

        const ctx: CommandContext = {
          args: [],
          flags: {},
          interactive: false,
          config: {},
        };

        const result = await callSubcommand?.action(ctx);

        expect(result?.success).toBe(false);
        expect(result?.exitCode).toBe(1);
      });

      it('should validate JSON args', async () => {
        mockMCPManager.loadConfig.mockResolvedValue(undefined);

        const { mcpCommand } = await import('@mroute/cli');
        const toolsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'tools');
        const callSubcommand = toolsSubcommand?.subcommands?.find(s => s.name === 'call');

        const ctx: CommandContext = {
          args: ['tool'],
          flags: { args: 'invalid json' },
          interactive: false,
          config: {},
        };

        const result = await callSubcommand?.action(ctx);

        expect(result?.success).toBe(false);
        expect(result?.exitCode).toBe(1);
        expect(mockOutput.printError).toHaveBeenCalledWith('Invalid JSON in --args flag');
      });
    });
  });

  // ===== MCP RESOURCES COMMAND =====

  describe('mcp resources', () => {
    it('should list all resources from all servers', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectAll.mockResolvedValue([
        { id: 'server-1', connected: true },
        { id: 'server-2', connected: true },
      ]);
      mockMCPManager.listAllResources.mockResolvedValue([
        { serverId: 'server-1', resource: { uri: 'file:///test1.txt', name: 'Test 1' } },
        { serverId: 'server-2', resource: { uri: 'file:///test2.txt', name: 'Test 2' } },
      ]);

      const { mcpCommand } = await import('@mroute/cli');
      const resourcesSubcommand = mcpCommand.subcommands?.find(s => s.name === 'resources');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await resourcesSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Available MCP Resources'));
    });

    it('should list resources from specific server', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectAll.mockResolvedValue([{ id: 'specific-server', connected: true }]);
      mockMCPManager.listResources.mockResolvedValue([
        { uri: 'file:///test.txt', name: 'Test' },
      ]);

      const { mcpCommand } = await import('@mroute/cli');
      const resourcesSubcommand = mcpCommand.subcommands?.find(s => s.name === 'resources');

      const ctx: CommandContext = {
        args: ['specific-server'],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await resourcesSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockMCPManager.listResources).toHaveBeenCalledWith('specific-server');
    });
  });

  // ===== MCP PROMPTS COMMAND =====

  describe('mcp prompts', () => {
    it('should list all prompts from all servers', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.connectAll.mockResolvedValue([
        { id: 'server-1', connected: true },
        { id: 'server-2', connected: true },
      ]);
      mockMCPManager.listAllPrompts.mockResolvedValue([
        { serverId: 'server-1', prompt: { name: 'prompt1', description: 'Prompt 1' } },
        { serverId: 'server-2', prompt: { name: 'prompt2', description: 'Prompt 2' } },
      ]);

      const { mcpCommand } = await import('@mroute/cli');
      const promptsSubcommand = mcpCommand.subcommands?.find(s => s.name === 'prompts');
      const listSubcommand = promptsSubcommand?.subcommands?.find(s => s.name === 'list');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await listSubcommand?.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Available MCP Prompts'));
    });
  });

  // ===== MAIN MCP COMMAND =====

  describe('mcp (main)', () => {
    it('should show help when no subcommand provided', async () => {
      const { mcpCommand } = await import('@mroute/cli');

      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
        config: {},
      };

      const result = await mcpCommand.action(ctx);

      expect(result?.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('SUBCOMMANDS'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('list'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('add'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('connect'));
    });
  });
});
