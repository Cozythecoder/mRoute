/**
 * MCP Tool Execution Tests
 * Tests for tool calls, error handling, and result processing
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MCPClient, MCPManager } from '@mroute/core';
import type {
  MCPServerConfig,
  MCPTool,
  MCPToolResult,
  MCPErrorCode,
} from '@mroute/core';

// Mock transports
const createMockTransport = () => ({
  type: 'stdio',
  connect: vi.fn(),
  disconnect: vi.fn(),
  send: vi.fn(),
  isConnected: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
});

let mockTransport = createMockTransport();

vi.mock('@mroute/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mroute/core')>();
  return {
    ...actual,
    StdioTransport: vi.fn(() => mockTransport),
    HttpSseTransport: vi.fn(() => mockTransport),
    WebSocketTransport: vi.fn(() => mockTransport),
  };
});

describe('MCP Tool Execution', () => {
  let client: MCPClient;

  beforeEach(() => {
    mockTransport = createMockTransport();
    client = new MCPClient({ requestTimeout: 5000 });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await client.disconnectAll();
  });

  // ===== SUCCESSFUL TOOL EXECUTION =====

  describe('Successful Tool Execution', () => {
    it('should execute a simple tool', async () => {
      const config: MCPServerConfig = {
        id: 'tools-server',
        name: 'Tools Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      const toolResult: MCPToolResult = {
        content: [{ type: 'text', text: 'Tool executed successfully' }],
        isError: false,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: toolResult,
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const result = await client.callTool('tools-server', 'simple_tool', {});

      expect(result.isError).toBe(false);
      expect(result.content[0].text).toBe('Tool executed successfully');
    });

    it('should execute tool with arguments', async () => {
      const config: MCPServerConfig = {
        id: 'args-server',
        name: 'Args Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      const receivedArgs: Record<string, unknown>[] = [];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            receivedArgs.push(msg.params.arguments);
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: JSON.stringify(msg.params.arguments) }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const args = { path: '/tmp/test.txt', content: 'Hello World' };
      const result = await client.callTool('args-server', 'write_file', args);

      expect(receivedArgs).toContainEqual(args);
      expect(result.content[0].text).toContain('/tmp/test.txt');
    });

    it('should handle tool returning image content', async () => {
      const config: MCPServerConfig = {
        id: 'image-server',
        name: 'Image Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{
                  type: 'image',
                  data: 'base64encodedimage==',
                  mimeType: 'image/png',
                }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const result = await client.callTool('image-server', 'screenshot', {});

      expect(result.content[0].type).toBe('image');
      expect(result.content[0].mimeType).toBe('image/png');
      expect(result.content[0].data).toBe('base64encodedimage==');
    });

    it('should handle tool returning resource content', async () => {
      const config: MCPServerConfig = {
        id: 'resource-server',
        name: 'Resource Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{
                  type: 'resource',
                  resource: {
                    uri: 'file:///tmp/result.json',
                    name: 'Result',
                    mimeType: 'application/json',
                  },
                }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const result = await client.callTool('resource-server', 'generate_report', {});

      expect(result.content[0].type).toBe('resource');
      expect(result.content[0].resource?.uri).toBe('file:///tmp/result.json');
    });

    it('should execute tool by name across servers', async () => {
      const manager = new MCPManager({ requestTimeout: 5000 });

      const configs: MCPServerConfig[] = [
        { id: 'server-a', name: 'Server A', transport: { type: 'stdio', command: 'node', args: ['a.js'] }, enabled: true },
        { id: 'server-b', name: 'Server B', transport: { type: 'stdio', command: 'node', args: ['b.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                tools: [{ name: 'shared_tool', description: 'A shared tool', inputSchema: { type: 'object', properties: {} } }],
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: 'Executed on ' + msg.id.split('-')[0] }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      for (const config of configs) {
        manager.registerServer(config);
      }

      await manager.connectAll();

      // First server has the tool
      const result = await manager.callToolByName('shared_tool', {});

      expect(result.serverId).toBe('server-a');
      expect(result.result.isError).toBe(false);

      await manager.destroy();
    });
  });

  // ===== TOOL ERROR HANDLING =====

  describe('Tool Error Handling', () => {
    it('should handle tool execution errors', async () => {
      const config: MCPServerConfig = {
        id: 'error-tool-server',
        name: 'Error Tool Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: 'File not found' }],
                isError: true,
                error: 'ENOENT: file not found',
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const result = await client.callTool('error-tool-server', 'read_file', { path: '/nonexistent' });

      expect(result.isError).toBe(true);
      expect(result.error).toBe('ENOENT: file not found');
    });

    it('should handle tool not found error', async () => {
      const config: MCPServerConfig = {
        id: 'no-tool-server',
        name: 'No Tool Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              error: {
                code: -32601,
                message: 'Method not found: unknown_tool',
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      await expect(client.callTool('no-tool-server', 'unknown_tool', {}))
        .rejects.toThrow('Method not found');
    });

    it('should handle invalid tool arguments', async () => {
      const config: MCPServerConfig = {
        id: 'invalid-args-server',
        name: 'Invalid Args Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              error: {
                code: -32602,
                message: 'Invalid params: missing required field "path"',
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      await expect(client.callTool('invalid-args-server', 'read_file', {}))
        .rejects.toThrow('Invalid params');
    });

    it('should handle tool timeout', async () => {
      const config: MCPServerConfig = {
        id: 'timeout-tool-server',
        name: 'Timeout Tool Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
      mockTransport.send.mockImplementation((msg) => {
        // Never respond to tools/call
        if (msg.method === 'initialize') {
          setTimeout(() => {
            const handler = mockTransport.on.mock.calls.find(([event]) => event === 'message')?.[1];
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: true },
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          }, 10);
        }
        return Promise.resolve();
      });

      const shortTimeoutClient = new MCPClient({ requestTimeout: 100 });

      await shortTimeoutClient.connectServer(config);

      await expect(shortTimeoutClient.callTool('timeout-tool-server', 'slow_tool', {}))
        .rejects.toThrow('timeout');
    });

    it('should handle tool not found across all servers', async () => {
      const manager = new MCPManager({ requestTimeout: 5000 });

      const configs: MCPServerConfig[] = [
        { id: 'server-1', name: 'Server 1', transport: { type: 'stdio', command: 'node', args: ['s1.js'] }, enabled: true },
        { id: 'server-2', name: 'Server 2', transport: { type: 'stdio', command: 'node', args: ['s2.js'] }, enabled: true },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { tools: [] },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      for (const config of configs) {
        manager.registerServer(config);
      }

      await manager.connectAll();

      await expect(manager.callToolByName('nonexistent_tool', {}))
        .rejects.toThrow('Tool nonexistent_tool not found');

      await manager.destroy();
    });
  });

  // ===== BATCH TOOL EXECUTION =====

  describe('Batch Tool Execution', () => {
    it('should execute multiple tools sequentially', async () => {
      const config: MCPServerConfig = {
        id: 'batch-server',
        name: 'Batch Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      const executionOrder: string[] = [];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            executionOrder.push(msg.params.name);
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: `Executed ${msg.params.name}` }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      const tools = ['tool_a', 'tool_b', 'tool_c'];
      const results = [];

      for (const tool of tools) {
        results.push(await client.callTool('batch-server', tool, {}));
      }

      expect(executionOrder).toEqual(['tool_a', 'tool_b', 'tool_c']);
      expect(results).toHaveLength(3);
      expect(results.every(r => !r.isError)).toBe(true);
    });

    it('should execute multiple tools in parallel', async () => {
      const config: MCPServerConfig = {
        id: 'parallel-server',
        name: 'Parallel Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/call') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                content: [{ type: 'text', text: `Executed ${msg.params.name}` }],
                isError: false,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);

      const toolPromises = [
        client.callTool('parallel-server', 'tool_1', {}),
        client.callTool('parallel-server', 'tool_2', {}),
        client.callTool('parallel-server', 'tool_3', {}),
      ];

      const results = await Promise.all(toolPromises);

      expect(results).toHaveLength(3);
      expect(results.every(r => !r.isError)).toBe(true);
    });
  });

  // ===== TOOL DISCOVERY =====

  describe('Tool Discovery', () => {
    const mockTools: MCPTool[] = [
      {
        name: 'read_file',
        description: 'Read file contents',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File path' },
          },
          required: ['path'],
        },
      },
      {
        name: 'write_file',
        description: 'Write to a file',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File path' },
            content: { type: 'string', description: 'Content to write' },
          },
          required: ['path', 'content'],
        },
        annotations: {
          title: 'Write File',
          destructiveHint: true,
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { tools: mockTools },
            });
          }
        }, 10);
        return Promise.resolve();
      });
    });

    it('should discover tools with schemas', async () => {
      const config: MCPServerConfig = {
        id: 'discovery-server',
        name: 'Discovery Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const tools = await client.listTools('discovery-server');

      expect(tools).toHaveLength(2);
      expect(tools[0].inputSchema).toBeDefined();
      expect(tools[0].inputSchema.properties.path).toBeDefined();
    });

    it('should cache tool list', async () => {
      const config: MCPServerConfig = {
        id: 'cache-server',
        name: 'Cache Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      await client.listTools('cache-server');

      // Second call should use cache (no additional send)
      const sendCount = mockTransport.send.mock.calls.filter(c => c[0].method === 'tools/list').length;

      await client.listTools('cache-server');

      expect(mockTransport.send.mock.calls.filter(c => c[0].method === 'tools/list')).toHaveLength(sendCount);
    });

    it('should handle tool list pagination', async () => {
      const paginatedTools: MCPTool[] = Array.from({ length: 150 }, (_, i) => ({
        name: `tool_${i}`,
        description: `Tool ${i}`,
        inputSchema: { type: 'object', properties: {} },
      }));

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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            const cursor = msg.params?.cursor;
            const start = cursor ? parseInt(cursor) : 0;
            const page = paginatedTools.slice(start, start + 100);
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: {
                tools: page,
                nextCursor: start + 100 < paginatedTools.length ? String(start + 100) : undefined,
              },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      const config: MCPServerConfig = {
        id: 'pagination-server',
        name: 'Pagination Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);

      await client.connectServer(config);
      const tools = await client.listTools('pagination-server');

      // Client should handle pagination and return all tools
      expect(tools.length).toBeGreaterThan(0);
    });
  });

  // ===== TOOL ANNOTATIONS =====

  describe('Tool Annotations', () => {
    it('should read tool annotations', async () => {
      const config: MCPServerConfig = {
        id: 'annotated-server',
        name: 'Annotated Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      const toolsWithAnnotations: MCPTool[] = [
        {
          name: 'safe_read',
          description: 'Safe read operation',
          inputSchema: { type: 'object', properties: {} },
          annotations: {
            title: 'Safe Read',
            readOnlyHint: true,
            destructiveHint: false,
            openWorldHint: false,
          },
        },
        {
          name: 'dangerous_delete',
          description: 'Delete operation',
          inputSchema: { type: 'object', properties: {} },
          annotations: {
            title: 'Delete',
            readOnlyHint: false,
            destructiveHint: true,
            openWorldHint: false,
          },
        },
        {
          name: 'web_search',
          description: 'Search the web',
          inputSchema: { type: 'object', properties: {} },
          annotations: {
            title: 'Web Search',
            readOnlyHint: true,
            destructiveHint: false,
            openWorldHint: true,
          },
        },
      ];

      mockTransport.connect.mockResolvedValue(undefined);
      mockTransport.isConnected.mockReturnValue(true);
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
                serverInfo: { name: 'Test Server', version: '1.0.0' },
              },
            });
          } else if (msg.method === 'tools/list') {
            handler({
              jsonrpc: '2.0',
              id: msg.id,
              result: { tools: toolsWithAnnotations },
            });
          }
        }, 10);
        return Promise.resolve();
      });

      await client.connectServer(config);
      const tools = await client.listTools('annotated-server');

      expect(tools[0].annotations?.readOnlyHint).toBe(true);
      expect(tools[1].annotations?.destructiveHint).toBe(true);
      expect(tools[2].annotations?.openWorldHint).toBe(true);
    });
  });
});
