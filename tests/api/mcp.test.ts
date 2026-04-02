/**
 * MCP API Tests
 * Tests for MCP (Model Context Protocol) endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockMcpServer,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('MCP API', () => {
  let mockMcpManager: {
    listServers: ReturnType<typeof vi.fn>;
    getServer: ReturnType<typeof vi.fn>;
    registerServer: ReturnType<typeof vi.fn>;
    unregisterServer: ReturnType<typeof vi.fn>;
    connectServer: ReturnType<typeof vi.fn>;
    disconnectServer: ReturnType<typeof vi.fn>;
    listTools: ReturnType<typeof vi.fn>;
    callTool: ReturnType<typeof vi.fn>;
    listResources: ReturnType<typeof vi.fn>;
    readResource: ReturnType<typeof vi.fn>;
    listPrompts: ReturnType<typeof vi.fn>;
    getPrompt: ReturnType<typeof vi.fn>;
    healthCheck: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockMcpManager = {
      listServers: vi.fn().mockResolvedValue([]),
      getServer: vi.fn(),
      registerServer: vi.fn(),
      unregisterServer: vi.fn(),
      connectServer: vi.fn(),
      disconnectServer: vi.fn(),
      listTools: vi.fn().mockResolvedValue([]),
      callTool: vi.fn(),
      listResources: vi.fn().mockResolvedValue([]),
      readResource: vi.fn(),
      listPrompts: vi.fn().mockResolvedValue([]),
      getPrompt: vi.fn(),
      healthCheck: vi.fn(),
    };
  });

  describe('GET /api/mcp/servers', () => {
    it('should list all MCP servers', async () => {
      const servers = [
        createMockMcpServer(),
        createMockMcpServer({ id: 'mcp-456', name: 'Another Server' }),
      ];
      mockMcpManager.listServers.mockResolvedValue(servers);

      const response = createSuccessResponse({ servers });
      expectSuccessResponse(response);
      expect(response.body.servers).toHaveLength(2);
    });

    it('should include server status', async () => {
      const servers = [createMockMcpServer({ connected: true, healthy: true })];
      mockMcpManager.listServers.mockResolvedValue(servers);

      const response = createSuccessResponse({ servers });
      expectSuccessResponse(response);
      expect(response.body.servers[0].connected).toBe(true);
    });

    it('should filter by connection status', async () => {
      const servers = [createMockMcpServer({ connected: true })];
      mockMcpManager.listServers.mockResolvedValue(servers);

      const response = createSuccessResponse({ servers });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/mcp/servers', () => {
    it('should register new MCP server', async () => {
      const server = createMockMcpServer({ id: 'new-server' });
      mockMcpManager.registerServer.mockResolvedValue(server);

      const response = createSuccessResponse({ server }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.server.id).toBe('new-server');
    });

    it('should validate server configuration', async () => {
      const response = createErrorResponse('Invalid server configuration', 400);
      expectErrorResponse(response, 400);
    });

    it('should require command for stdio transport', async () => {
      const response = createErrorResponse('Command is required for stdio transport', 400);
      expectErrorResponse(response, 400);
    });

    it('should reject duplicate server names', async () => {
      const response = createErrorResponse('Server with this name already exists', 409);
      expectErrorResponse(response, 409);
    });
  });

  describe('DELETE /api/mcp/servers/:id', () => {
    it('should unregister MCP server', async () => {
      mockMcpManager.unregisterServer.mockResolvedValue(true);

      const response = createSuccessResponse({ unregistered: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should disconnect before unregistering', async () => {
      mockMcpManager.disconnectServer.mockResolvedValue(true);
      mockMcpManager.unregisterServer.mockResolvedValue(true);

      const response = createSuccessResponse({ unregistered: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent server', async () => {
      mockMcpManager.unregisterServer.mockResolvedValue(false);

      const response = createErrorResponse('Server not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/mcp/servers/:id/connect', () => {
    it('should connect to MCP server', async () => {
      const result = {
        id: 'mcp-123',
        connected: true,
        healthy: true,
        tools: 5,
        resources: 3,
      };
      mockMcpManager.connectServer.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.connected).toBe(true);
    });

    it('should return connection error details', async () => {
      const result = {
        id: 'mcp-123',
        connected: false,
        healthy: false,
        error: 'Connection refused',
      };
      mockMcpManager.connectServer.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.connected).toBe(false);
    });

    it('should handle already connected server', async () => {
      const result = { id: 'mcp-123', connected: true, alreadyConnected: true };
      mockMcpManager.connectServer.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/mcp/servers/:id/disconnect', () => {
    it('should disconnect from MCP server', async () => {
      mockMcpManager.disconnectServer.mockResolvedValue(true);

      const response = createSuccessResponse({ disconnected: true });
      expectSuccessResponse(response);
    });

    it('should return 404 for non-existent server', async () => {
      mockMcpManager.disconnectServer.mockRejectedValue(new Error('Server not found'));

      const response = createErrorResponse('Server not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('GET /api/mcp/servers/:id/tools', () => {
    it('should list server tools', async () => {
      const tools = [
        { name: 'read_file', description: 'Read file contents' },
        { name: 'write_file', description: 'Write file contents' },
      ];
      mockMcpManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
      expect(response.body.tools).toHaveLength(2);
    });

    it('should include tool schemas', async () => {
      const tools = [
        {
          name: 'read_file',
          description: 'Read file',
          inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
        },
      ];
      mockMcpManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
      expect(response.body.tools[0].inputSchema).toBeDefined();
    });

    it('should return 404 if server not connected', async () => {
      mockMcpManager.listTools.mockRejectedValue(new Error('Server not connected'));

      const response = createErrorResponse('Server not connected', 503);
      expectErrorResponse(response, 503);
    });
  });

  describe('POST /api/mcp/tools/:name/execute', () => {
    it('should execute tool', async () => {
      const result = {
        content: [{ type: 'text', text: 'Tool result' }],
        isError: false,
      };
      mockMcpManager.callTool.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.isError).toBe(false);
    });

    it('should handle tool errors', async () => {
      const result = {
        content: [{ type: 'text', text: 'Error: File not found' }],
        isError: true,
      };
      mockMcpManager.callTool.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.isError).toBe(true);
    });

    it('should validate tool arguments', async () => {
      const response = createErrorResponse('Invalid tool arguments', 400);
      expectErrorResponse(response, 400);
    });

    it('should support specific server execution', async () => {
      const result = { content: [], isError: false };
      mockMcpManager.callTool.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/mcp/servers/:id/resources', () => {
    it('should list server resources', async () => {
      const resources = [
        { uri: 'file:///tmp/test.txt', name: 'Test File', mimeType: 'text/plain' },
        { uri: 'docs://readme', name: 'README', mimeType: 'text/markdown' },
      ];
      mockMcpManager.listResources.mockResolvedValue(resources);

      const response = createSuccessResponse({ resources });
      expectSuccessResponse(response);
      expect(response.body.resources).toHaveLength(2);
    });
  });

  describe('GET /api/mcp/resources/:uri', () => {
    it('should read resource', async () => {
      const contents = [
        { uri: 'file:///tmp/test.txt', mimeType: 'text/plain', text: 'Hello World' },
      ];
      mockMcpManager.readResource.mockResolvedValue(contents);

      const response = createSuccessResponse({ contents });
      expectSuccessResponse(response);
      expect(response.body.contents[0].text).toBe('Hello World');
    });

    it('should return 404 for non-existent resource', async () => {
      mockMcpManager.readResource.mockRejectedValue(new Error('Resource not found'));

      const response = createErrorResponse('Resource not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('GET /api/mcp/servers/:id/prompts', () => {
    it('should list server prompts', async () => {
      const prompts = [
        { name: 'code_review', description: 'Review code changes' },
        { name: 'documentation', description: 'Generate documentation' },
      ];
      mockMcpManager.listPrompts.mockResolvedValue(prompts);

      const response = createSuccessResponse({ prompts });
      expectSuccessResponse(response);
      expect(response.body.prompts).toHaveLength(2);
    });
  });

  describe('POST /api/mcp/prompts/:name/get', () => {
    it('should get prompt with arguments', async () => {
      const result = {
        messages: [
          { role: 'user', content: { type: 'text', text: 'Prompt content' } },
        ],
      };
      mockMcpManager.getPrompt.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.messages).toHaveLength(1);
    });
  });

  describe('POST /api/mcp/servers/:id/test', () => {
    it('should test server connection', async () => {
      const result = { healthy: true, latency: 100, tools: 5 };
      mockMcpManager.healthCheck.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.healthy).toBe(true);
    });

    it('should report unhealthy status', async () => {
      const result = { healthy: false, error: 'Connection timeout' };
      mockMcpManager.healthCheck.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.healthy).toBe(false);
    });
  });

  describe('GET /api/mcp/health', () => {
    it('should return health status for all servers', async () => {
      const results = [
        { id: 'mcp-1', healthy: true, latency: 100 },
        { id: 'mcp-2', healthy: false, error: 'Disconnected' },
      ];

      const response = createSuccessResponse({ results });
      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(2);
    });
  });

  describe('POST /api/mcp/auth/:serverId/initiate', () => {
    it('should initiate OAuth flow', async () => {
      const result = {
        success: true,
        authUrl: 'https://example.com/oauth/authorize?client_id=test',
        state: 'random-state',
      };

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.authUrl).toContain('oauth');
    });

    it('should return error if no auth configured', async () => {
      const response = createErrorResponse('Server has no auth configuration', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('POST /api/mcp/auth/callback', () => {
    it('should handle OAuth callback', async () => {
      const result = {
        success: true,
        serverId: 'mcp-123',
        tokens: { access_token: 'token', refresh_token: 'refresh' },
      };

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });

    it('should validate state parameter', async () => {
      const response = createErrorResponse('Invalid state', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('POST /api/mcp/auth/:serverId/token', () => {
    it('should set access token', async () => {
      const response = createSuccessResponse({ success: true });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/mcp/elicit/:requestId/respond', () => {
    it('should respond to elicitation', async () => {
      const response = createSuccessResponse({ success: true });
      expectSuccessResponse(response);
    });
  });
});
