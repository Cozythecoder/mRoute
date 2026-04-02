/**
 * MCP Client Tests
 * Comprehensive tests for the MCPClient class
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MCPClient } from '@mroute/core';
import type {
  MCPServerConfig,
  MCPTool,
  MCPResource,
  MCPPrompt,
  MCPElicitationRequest,
} from '@mroute/core';

// Mock transport implementations
const mockTransport = {
  type: 'stdio',
  connect: vi.fn(),
  disconnect: vi.fn(),
  send: vi.fn(),
  isConnected: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
};

vi.mock('@mroute/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mroute/core')>();
  return {
    ...actual,
    StdioTransport: vi.fn(() => mockTransport),
    HttpSseTransport: vi.fn(() => mockTransport),
    WebSocketTransport: vi.fn(() => mockTransport),
  };
});

describe('MCPClient', () => {
  let client: MCPClient;

  beforeEach(() => {
    client = new MCPClient({ requestTimeout: 5000 });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await client.disconnectAll();
  });

  // ===== SERVER CONNECTION TESTS =====

  describe('Server Connection', () => {
    it('should connect to an MCP server', async () => {
      const config: MCPServerConfig = {
        id: 'test-server',
        name: 'Test Server',
        transport: {
          type: 'stdio',
          command: 'node',
          args: ['server.js'],
        },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
      mockTransport.send.mockImplementation((msg) => {
        // Simulate successful initialize response
        if (msg.method === 'initialize') {
          setTimeout(() => {
            mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1]({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: true, resources: true, prompts: true },
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          }, 10);
        }
        return Promise.resolve();
      });

      const status = await client.connectServer(config);

      expect(status.connected).toBe(true);
      expect(status.id).toBe('test-server');
    });

    it('should handle connection failure', async () => {
      const config: MCPServerConfig = {
        id: 'failing-server',
        name: 'Failing Server',
        transport: {
          type: 'stdio',
          command: 'node',
          args: ['nonexistent.js'],
        },
        enabled: true,
      };

      mockTransport.connect.mockRejectedValue(new Error('Connection failed'));

      await expect(client.connectServer(config)).rejects.toThrow('Connection failed');
    });

    it('should disconnect from a server', async () => {
      const config: MCPServerConfig = {
        id: 'disconnect-server',
        name: 'Disconnect Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      await client.disconnectServer('disconnect-server');

      expect(mockTransport.disconnect).toHaveBeenCalled();
    });

    it('should disconnect from all servers', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'server-1', name: 'Server 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'server-2', name: 'Server 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      await client.disconnectAll();

      expect(mockTransport.disconnect).toHaveBeenCalledTimes(2);
    });

    it('should emit server:connected event', async () => {
      const config: MCPServerConfig = {
        id: 'event-server',
        name: 'Event Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const connectedHandler = vi.fn();
      client.on('server:connected', connectedHandler);

      await client.connectServer(config);

      expect(connectedHandler).toHaveBeenCalledWith({ serverId: 'event-server' });
    });

    it('should emit server:disconnected event', async () => {
      const config: MCPServerConfig = {
        id: 'disconnect-event-server',
        name: 'Disconnect Event Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const disconnectedHandler = vi.fn();
      client.on('server:disconnected', disconnectedHandler);

      await client.connectServer(config);
      await client.disconnectServer('disconnect-event-server');

      expect(disconnectedHandler).toHaveBeenCalledWith({ serverId: 'disconnect-event-server' });
    });

    it('should handle reconnection to existing server', async () => {
      const config: MCPServerConfig = {
        id: 'reconnect-server',
        name: 'Reconnect Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      // Second connect should disconnect first
      mockTransport.disconnect.mockClear();
      await client.connectServer(config);

      expect(mockTransport.disconnect).toHaveBeenCalled();
    });
  });

  // ===== SERVER STATUS TESTS =====

  describe('Server Status', () => {
    it('should get server status', async () => {
      const config: MCPServerConfig = {
        id: 'status-server',
        name: 'Status Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const status = client.getServerStatus('status-server');

      expect(status).toBeDefined();
      expect(status?.id).toBe('status-server');
      expect(status?.connected).toBe(true);
    });

    it('should get all server statuses', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'server-a', name: 'Server A', transport: { type: 'stdio', command: 'node', args: ['a.js'] }, enabled: true },
        { id: 'server-b', name: 'Server B', transport: { type: 'stdio', command: 'node', args: ['b.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      const statuses = client.getAllServerStatuses();

      expect(statuses).toHaveLength(2);
      expect(statuses.map(s => s.id)).toContain('server-a');
      expect(statuses.map(s => s.id)).toContain('server-b');
    });

    it('should check if server is connected', async () => {
      const config: MCPServerConfig = {
        id: 'check-server',
        name: 'Check Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      expect(client.isServerConnected('check-server')).toBe(false);

      await client.connectServer(config);

      expect(client.isServerConnected('check-server')).toBe(true);
    });
  });

  // ===== TOOL OPERATIONS TESTS =====

  describe('Tool Operations', () => {
    const mockTools: MCPTool[] = [
      {
        name: 'read_file',
        description: 'Read a file',
        inputSchema: {
          type: 'object',
          properties: { path: { type: 'string' } },
          required: ['path'],
        },
      },
      {
        name: 'write_file',
        description: 'Write to a file',
        inputSchema: {
          type: 'object',
          properties: { path: { type: 'string' }, content: { type: 'string' } },
          required: ['path', 'content'],
        },
      },
    ];

    beforeEach(() => {
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: true },
                serverInfo: { name: 'Tool Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { tools: mockTools },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: 'Tool executed' }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });
    });

    it('should list tools from a server', async () => {
      const config: MCPServerConfig = {
        id: 'tools-server',
        name: 'Tools Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const tools = await client.listTools('tools-server');

      expect(tools).toHaveLength(2);
      expect(tools[0].name).toBe('read_file');
    });

    it('should list all tools from all servers', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'tools-server-1', name: 'Tools Server 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'tools-server-2', name: 'Tools Server 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      const allTools = await client.listAllTools();

      expect(allTools).toHaveLength(4);
    });

    it('should call a tool on a server', async () => {
      const config: MCPServerConfig = {
        id: 'call-server',
        name: 'Call Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const result = await client.callTool('call-server', 'read_file', { path: '/test.txt' });

      expect(result.isError).toBe(false);
      expect(result.content[0].text).toBe('Tool executed');
    });

    it('should emit tools:changed event when tools are discovered', async () => {
      const config: MCPServerConfig = {
        id: 'tools-change-server',
        name: 'Tools Change Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const toolsChangedHandler = vi.fn();
      client.on('tools:changed', toolsChangedHandler);

      await client.connectServer(config);
      await client.listTools('tools-change-server');

      expect(toolsChangedHandler).toHaveBeenCalled();
    });

    it('should throw error when listing tools from disconnected server', async () => {
      await expect(client.listTools('nonexistent')).rejects.toThrow('not found');
    });

    it('should throw error when calling tool on disconnected server', async () => {
      await expect(client.callTool('nonexistent', 'read_file', {})).rejects.toThrow('not found');
    });
  });

  // ===== RESOURCE OPERATIONS TESTS =====

  describe('Resource Operations', () => {
    const mockResources: MCPResource[] = [
      { uri: 'file:///tmp/test.txt', name: 'Test File', mimeType: 'text/plain' },
      { uri: 'docs://readme.md', name: 'README', mimeType: 'text/markdown' },
    ];

    beforeEach(() => {
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { resources: true },
                serverInfo: { name: 'Resource Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'resources/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { resources: mockResources },
            });
          } else if (msg.method === 'resources/read') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                contents: [{ uri: msg.params.uri, mimeType: 'text/plain', text: 'File content' }],
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });
    });

    it('should list resources from a server', async () => {
      const config: MCPServerConfig = {
        id: 'resources-server',
        name: 'Resources Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const resources = await client.listResources('resources-server');

      expect(resources).toHaveLength(2);
      expect(resources[0].uri).toBe('file:///tmp/test.txt');
    });

    it('should list all resources from all servers', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'res-server-1', name: 'Res Server 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'res-server-2', name: 'Res Server 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      const allResources = await client.listAllResources();

      expect(allResources).toHaveLength(4);
    });

    it('should read a resource from a server', async () => {
      const config: MCPServerConfig = {
        id: 'read-server',
        name: 'Read Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const contents = await client.readResource('read-server', 'file:///tmp/test.txt');

      expect(contents).toHaveLength(1);
      expect(contents[0].text).toBe('File content');
    });

    it('should emit resources:changed event', async () => {
      const config: MCPServerConfig = {
        id: 'resources-change-server',
        name: 'Resources Change Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const resourcesChangedHandler = vi.fn();
      client.on('resources:changed', resourcesChangedHandler);

      await client.connectServer(config);
      await client.listResources('resources-change-server');

      expect(resourcesChangedHandler).toHaveBeenCalled();
    });
  });

  // ===== PROMPT OPERATIONS TESTS =====

  describe('Prompt Operations', () => {
    const mockPrompts: MCPPrompt[] = [
      { name: 'code_review', description: 'Review code changes' },
      { name: 'documentation', description: 'Generate documentation' },
    ];

    beforeEach(() => {
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { prompts: true },
                serverInfo: { name: 'Prompt Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'prompts/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { prompts: mockPrompts },
            });
          } else if (msg.method === 'prompts/get') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                description: 'Generated prompt',
                messages: [{ role: 'user', content: { type: 'text', text: 'Prompt content' } }],
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });
    });

    it('should list prompts from a server', async () => {
      const config: MCPServerConfig = {
        id: 'prompts-server',
        name: 'Prompts Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const prompts = await client.listPrompts('prompts-server');

      expect(prompts).toHaveLength(2);
      expect(prompts[0].name).toBe('code_review');
    });

    it('should list all prompts from all servers', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'prompt-server-1', name: 'Prompt Server 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'prompt-server-2', name: 'Prompt Server 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      const allPrompts = await client.listAllPrompts();

      expect(allPrompts).toHaveLength(4);
    });

    it('should get a prompt from a server', async () => {
      const config: MCPServerConfig = {
        id: 'get-prompt-server',
        name: 'Get Prompt Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const result = await client.getPrompt('get-prompt-server', 'code_review');

      expect(result.description).toBe('Generated prompt');
      expect(result.messages).toHaveLength(1);
    });

    it('should emit prompts:changed event', async () => {
      const config: MCPServerConfig = {
        id: 'prompts-change-server',
        name: 'Prompts Change Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const promptsChangedHandler = vi.fn();
      client.on('prompts:changed', promptsChangedHandler);

      await client.connectServer(config);
      await client.listPrompts('prompts-change-server');

      expect(promptsChangedHandler).toHaveBeenCalled();
    });
  });

  // ===== HEALTH CHECK TESTS =====

  describe('Health Check', () => {
    beforeEach(() => {
      mockTransport.send.mockImplementation((msg) => {
        setTimeout(() => {
          const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
          if (msg.method === 'initialize') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: {},
                serverInfo: { name: 'Health Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'ping') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {},
            });
          }
        }, 10);
        return Promise.resolve();
      });
    });

    it('should perform health check on a server', async () => {
      const config: MCPServerConfig = {
        id: 'health-server',
        name: 'Health Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const healthy = await client.healthCheck('health-server');

      expect(healthy).toBe(true);
    });

    it('should perform health check on all servers', async () => {
      const configs: MCPServerConfig[] = [
        { id: 'health-1', name: 'Health 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'health-2', name: 'Health 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      for (const config of configs) {
        await client.connectServer(config);
      }

      const results = await client.healthCheckAll();

      expect(results).toHaveLength(2);
      expect(results.every(r => r.healthy)).toBe(true);
    });

    it('should emit health_check event', async () => {
      const config: MCPServerConfig = {
        id: 'health-event-server',
        name: 'Health Event Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      const healthHandler = vi.fn();
      client.on('server:health_check', healthHandler);

      await client.connectServer(config);
      await client.healthCheck('health-event-server');

      expect(healthHandler).toHaveBeenCalledWith({ serverId: 'health-event-server', healthy: true });
    });
  });

  // ===== ELICITATION TESTS =====

  describe('Elicitation', () => {
    it('should handle elicitation request', async () => {
      const config: MCPServerConfig = {
        id: 'elicit-server',
        name: 'Elicit Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'elicit-1',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      const elicitHandler = vi.fn();
      client.on('elicit', elicitHandler);

      const elicitationPromise = client.handleElicitation('elicit-server', request);

      // Wait for elicitation event
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(elicitHandler).toHaveBeenCalledWith({
        serverId: 'elicit-server',
        request,
      });

      // Respond to elicitation
      client.respondToElicitation('elicit-1', '/test/path.txt');

      const result = await elicitationPromise;
      expect(result).toBe('/test/path.txt');
    });

    it('should handle elicitation timeout', async () => {
      const config: MCPServerConfig = {
        id: 'elicit-timeout-server',
        name: 'Elicit Timeout Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      // Create client with short timeout
      const shortTimeoutClient = new MCPClient({ requestTimeout: 100 });
      await shortTimeoutClient.connectServer(config);

      const request: MCPElicitationRequest = {
        id: 'elicit-timeout-1',
        toolName: 'read_file',
        field: 'path',
        prompt: 'Enter file path:',
        type: 'string',
        required: true,
      };

      await expect(shortTimeoutClient.handleElicitation('elicit-timeout-server', request))
        .rejects.toThrow('timeout');
    });
  });

  // ===== ERROR HANDLING TESTS =====

  describe('Error Handling', () => {
    it('should handle server errors', async () => {
      const config: MCPServerConfig = {
        id: 'error-server',
        name: 'Error Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
      mockTransport.send.mockRejectedValue(new Error('Send failed'));

      const errorHandler = vi.fn();
      client.on('server:error', errorHandler);

      await client.connectServer(config);

      // Trigger an error by trying to list tools
      await expect(client.listTools('error-server')).rejects.toThrow();
    });

    it('should handle timeout errors', async () => {
      const config: MCPServerConfig = {
        id: 'timeout-server',
        name: 'Timeout Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      // Don't respond to messages
      mockTransport.send.mockResolvedValue(undefined);

      const shortTimeoutClient = new MCPClient({ requestTimeout: 50 });
      await shortTimeoutClient.connectServer(config);

      await expect(shortTimeoutClient.listTools('timeout-server')).rejects.toThrow('timeout');
    });
  });
});
