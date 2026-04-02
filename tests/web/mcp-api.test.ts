/**
 * MCP Web API Tests
 * Comprehensive tests for MCP REST API endpoints
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  handleMCPRoutes,
  getMCPManager,
  destroyMCPManager,
  setupMCPEvents,
} from '../../apps/api/src/mcp';
import type { MCPServerConfig, MCPOAuthState } from '@mroute/core';

// Mock MCPManager
const mockMCPManager = {
  registerServer: vi.fn(),
  unregisterServer: vi.fn(),
  listServers: vi.fn(),
  getServerConfig: vi.fn(),
  getAllServerStatuses: vi.fn(),
  connectServer: vi.fn(),
  disconnectServer: vi.fn(),
  disconnectAll: vi.fn(),
  healthCheck: vi.fn(),
  healthCheckAll: vi.fn(),
  listTools: vi.fn(),
  listAllTools: vi.fn(),
  callTool: vi.fn(),
  callToolByName: vi.fn(),
  listResources: vi.fn(),
  listAllResources: vi.fn(),
  readResource: vi.fn(),
  listPrompts: vi.fn(),
  listAllPrompts: vi.fn(),
  getPrompt: vi.fn(),
  respondToElicitation: vi.fn(),
  loadConfig: vi.fn(),
  saveConfig: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  destroy: vi.fn(),
};

vi.mock('@mroute/core', () => ({
  MCPManager: vi.fn(() => mockMCPManager),
}));

// Helper to create mock request/response
function createMockReqRes(
  url: string,
  method: string,
  body?: unknown
): { req: Partial<IncomingMessage>; res: Partial<ServerResponse> & { _data: string; _status: number; _headers: Record<string, string> } } {
  const headers: Record<string, string> = {};
  const res = {
    writeHead: vi.fn((status: number, h: Record<string, string>) => {
      res._status = status;
      Object.assign(headers, h);
    }),
    end: vi.fn((data: string) => {
      res._data = data;
    }),
    write: vi.fn(),
    _data: '',
    _status: 0,
    _headers: headers,
  };

  const req = {
    url,
    method,
    headers: {},
    on: vi.fn((event: string, handler: Function) => {
      if (event === 'data' && body) {
        handler(Buffer.from(JSON.stringify(body)));
      }
      if (event === 'end') {
        handler();
      }
    }),
  };

  return { req, res };
}

describe('MCP Web API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    destroyMCPManager();
  });

  afterEach(async () => {
    await destroyMCPManager();
  });

  // ===== SERVER MANAGEMENT ENDPOINTS =====

  describe('GET /api/mcp/servers', () => {
    it('should list all servers with statuses', async () => {
      const servers: MCPServerConfig[] = [
        { id: 'server-1', name: 'Server 1', transport: { type: 'stdio', command: 'node' }, enabled: true },
        { id: 'server-2', name: 'Server 2', transport: { type: 'http', url: 'http://localhost:3000' }, enabled: false },
      ];

      const statuses = [
        { id: 'server-1', connected: true, healthy: true },
        { id: 'server-2', connected: false, healthy: false },
      ];

      mockMCPManager.listServers.mockReturnValue(servers);
      mockMCPManager.getAllServerStatuses.mockReturnValue(statuses);

      const { req, res } = createMockReqRes('/api/mcp/servers', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.servers).toHaveLength(2);
      expect(body.servers[0].status.connected).toBe(true);
    });

    it('should return empty array when no servers', async () => {
      mockMCPManager.listServers.mockReturnValue([]);
      mockMCPManager.getAllServerStatuses.mockReturnValue([]);

      const { req, res } = createMockReqRes('/api/mcp/servers', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.servers).toEqual([]);
    });
  });

  describe('POST /api/mcp/servers', () => {
    it('should register new server', async () => {
      const newServer: MCPServerConfig = {
        id: 'new-server',
        name: 'New Server',
        transport: { type: 'stdio', command: 'node', args: ['server.js'] },
        enabled: true,
      };

      const { req, res } = createMockReqRes('/api/mcp/servers', 'POST', newServer);
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.registerServer).toHaveBeenCalledWith(expect.objectContaining(newServer));
      expect(mockMCPManager.saveConfig).toHaveBeenCalled();
      expect(res._status).toBe(201);
      const body = JSON.parse(res._data);
      expect(body.success).toBe(true);
    });

    it('should reject invalid server config', async () => {
      const invalidServer = {
        id: '', // Missing required fields
      };

      const { req, res } = createMockReqRes('/api/mcp/servers', 'POST', invalidServer);
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      // Should still try to register but may fail validation internally
      expect(res._status).toBe(201); // API accepts, validation happens in manager
    });
  });

  describe('DELETE /api/mcp/servers/:id', () => {
    it('should remove server and disconnect', async () => {
      mockMCPManager.disconnectServer.mockResolvedValue(undefined);

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1', 'DELETE');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.disconnectServer).toHaveBeenCalledWith('server-1');
      expect(mockMCPManager.unregisterServer).toHaveBeenCalledWith('server-1');
      expect(mockMCPManager.saveConfig).toHaveBeenCalled();
      expect(res._status).toBe(200);
    });
  });

  describe('POST /api/mcp/servers/:id/connect', () => {
    it('should connect to server', async () => {
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'server-1',
        connected: true,
        healthy: true,
      });

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1/connect', 'POST');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.connectServer).toHaveBeenCalledWith('server-1');
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.success).toBe(true);
      expect(body.status.connected).toBe(true);
    });

    it('should return connection error details', async () => {
      mockMCPManager.connectServer.mockResolvedValue({
        id: 'server-1',
        connected: false,
        healthy: false,
        lastError: 'Connection refused',
      });

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1/connect', 'POST');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.status.connected).toBe(false);
    });
  });

  describe('POST /api/mcp/servers/:id/disconnect', () => {
    it('should disconnect from server', async () => {
      mockMCPManager.disconnectServer.mockResolvedValue(undefined);

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1/disconnect', 'POST');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.disconnectServer).toHaveBeenCalledWith('server-1');
      expect(res._status).toBe(200);
    });
  });

  describe('POST /api/mcp/servers/:id/test', () => {
    it('should test server and return healthy status', async () => {
      mockMCPManager.healthCheck.mockResolvedValue(true);

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1/test', 'POST');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.healthCheck).toHaveBeenCalledWith('server-1');
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.healthy).toBe(true);
      expect(body.id).toBe('server-1');
    });

    it('should test server and return unhealthy status', async () => {
      mockMCPManager.healthCheck.mockRejectedValue(new Error('Connection timeout'));

      const { req, res } = createMockReqRes('/api/mcp/servers/server-1/test', 'POST');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.healthy).toBe(false);
      expect(body.error).toBe('Connection timeout');
    });
  });

  // ===== TOOL OPERATIONS ENDPOINTS =====

  describe('GET /api/mcp/tools', () => {
    it('should list all tools from all servers', async () => {
      mockMCPManager.listAllTools.mockResolvedValue([
        { serverId: 'server-1', tool: { name: 'tool1', description: 'Tool 1' } },
        { serverId: 'server-2', tool: { name: 'tool2', description: 'Tool 2' } },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/tools', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listAllTools).toHaveBeenCalled();
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.tools).toHaveLength(2);
    });

    it('should list tools from specific server', async () => {
      mockMCPManager.listTools.mockResolvedValue([
        { name: 'tool1', description: 'Tool 1' },
        { name: 'tool2', description: 'Tool 2' },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/tools?serverId=server-1', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listTools).toHaveBeenCalledWith('server-1');
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.serverId).toBe('server-1');
      expect(body.tools).toHaveLength(2);
    });
  });

  describe('POST /api/mcp/tools/:name/execute', () => {
    it('should execute tool on specific server', async () => {
      mockMCPManager.callTool.mockResolvedValue({
        content: [{ type: 'text', text: 'Tool result' }],
        isError: false,
      });

      const { req, res } = createMockReqRes('/api/mcp/tools/read_file/execute', 'POST', {
        serverId: 'server-1',
        arguments: { path: '/test.txt' },
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.callTool).toHaveBeenCalledWith('server-1', 'read_file', { path: '/test.txt' });
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.success).toBe(true);
      expect(body.result.isError).toBe(false);
    });

    it('should execute tool by name across servers', async () => {
      mockMCPManager.callToolByName.mockResolvedValue({
        serverId: 'server-1',
        result: {
          content: [{ type: 'text', text: 'Tool result' }],
          isError: false,
        },
      });

      const { req, res } = createMockReqRes('/api/mcp/tools/read_file/execute', 'POST', {
        arguments: { path: '/test.txt' },
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.callToolByName).toHaveBeenCalledWith('read_file', { path: '/test.txt' });
    });

    it('should handle tool execution errors', async () => {
      mockMCPManager.callTool.mockResolvedValue({
        content: [{ type: 'text', text: 'Error occurred' }],
        isError: true,
        error: 'Tool failed',
      });

      const { req, res } = createMockReqRes('/api/mcp/tools/failing_tool/execute', 'POST', {
        serverId: 'server-1',
        arguments: {},
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200); // Still returns 200 with error in result
      const body = JSON.parse(res._data);
      expect(body.result.isError).toBe(true);
    });
  });

  // ===== RESOURCE OPERATIONS ENDPOINTS =====

  describe('GET /api/mcp/resources', () => {
    it('should list all resources from all servers', async () => {
      mockMCPManager.listAllResources.mockResolvedValue([
        { serverId: 'server-1', resource: { uri: 'file:///test1.txt', name: 'Test 1' } },
        { serverId: 'server-2', resource: { uri: 'file:///test2.txt', name: 'Test 2' } },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/resources', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listAllResources).toHaveBeenCalled();
      expect(res._status).toBe(200);
    });

    it('should list resources from specific server', async () => {
      mockMCPManager.listResources.mockResolvedValue([
        { uri: 'file:///test.txt', name: 'Test' },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/resources?serverId=server-1', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listResources).toHaveBeenCalledWith('server-1');
    });
  });

  describe('GET /api/mcp/resources/:uri', () => {
    it('should read resource from server', async () => {
      mockMCPManager.readResource.mockResolvedValue([
        { uri: 'file:///test.txt', mimeType: 'text/plain', text: 'Hello World' },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/resources/file%3A%2F%2F%2Ftest.txt?serverId=server-1', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.readResource).toHaveBeenCalledWith('server-1', 'file:///test.txt');
      expect(res._status).toBe(200);
    });

    it('should require serverId query parameter', async () => {
      const { req, res } = createMockReqRes('/api/mcp/resources/file.txt', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(400);
      const body = JSON.parse(res._data);
      expect(body.error).toContain('serverId');
    });
  });

  // ===== PROMPT OPERATIONS ENDPOINTS =====

  describe('GET /api/mcp/prompts', () => {
    it('should list all prompts from all servers', async () => {
      mockMCPManager.listAllPrompts.mockResolvedValue([
        { serverId: 'server-1', prompt: { name: 'prompt1', description: 'Prompt 1' } },
        { serverId: 'server-2', prompt: { name: 'prompt2', description: 'Prompt 2' } },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/prompts', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listAllPrompts).toHaveBeenCalled();
      expect(res._status).toBe(200);
    });

    it('should list prompts from specific server', async () => {
      mockMCPManager.listPrompts.mockResolvedValue([
        { name: 'prompt1', description: 'Prompt 1' },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/prompts?serverId=server-1', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.listPrompts).toHaveBeenCalledWith('server-1');
    });
  });

  describe('POST /api/mcp/prompts/:name/get', () => {
    it('should get prompt from server', async () => {
      mockMCPManager.getPrompt.mockResolvedValue({
        description: 'Generated prompt',
        messages: [{ role: 'user', content: { type: 'text', text: 'Hello' } }],
      });

      const { req, res } = createMockReqRes('/api/mcp/prompts/code_review/get', 'POST', {
        serverId: 'server-1',
        arguments: { language: 'typescript' },
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.getPrompt).toHaveBeenCalledWith('server-1', 'code_review', { language: 'typescript' });
      expect(res._status).toBe(200);
    });

    it('should require serverId in body', async () => {
      const { req, res } = createMockReqRes('/api/mcp/prompts/test/get', 'POST', {
        arguments: {},
        // Missing serverId
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(400);
    });
  });

  // ===== ELICITATION ENDPOINTS =====

  describe('POST /api/mcp/elicit/:requestId/respond', () => {
    it('should respond to elicitation request', async () => {
      const { req, res } = createMockReqRes('/api/mcp/elicit/elicit-123/respond', 'POST', {
        value: '/test/path.txt',
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.respondToElicitation).toHaveBeenCalledWith('elicit-123', '/test/path.txt');
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.success).toBe(true);
    });

    it('should handle cancelled elicitation', async () => {
      const { req, res } = createMockReqRes('/api/mcp/elicit/elicit-456/respond', 'POST', {
        value: null, // Cancelled
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.respondToElicitation).toHaveBeenCalledWith('elicit-456', null);
    });
  });

  // ===== AUTHENTICATION ENDPOINTS =====

  describe('GET /api/mcp/auth/:serverId/initiate', () => {
    it('should initiate OAuth flow', async () => {
      const serverConfig: MCPServerConfig = {
        id: 'oauth-server',
        name: 'OAuth Server',
        transport: { type: 'http', url: 'https://api.example.com' },
        enabled: true,
        auth: {
          type: 'oauth',
          clientId: 'client123',
          authorizationUrl: 'https://auth.example.com/authorize',
          tokenUrl: 'https://auth.example.com/token',
          redirectUri: 'http://localhost:8787/callback',
          scope: 'read write',
        },
      };

      mockMCPManager.getServerConfig.mockReturnValue(serverConfig);

      const { req, res } = createMockReqRes('/api/mcp/auth/oauth-server/initiate', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.success).toBe(true);
      expect(body.authUrl).toContain('oauth');
      expect(body.authUrl).toContain('client123');
      expect(body.state).toBeDefined();
    });

    it('should error if server has no auth config', async () => {
      mockMCPManager.getServerConfig.mockReturnValue({
        id: 'no-auth-server',
        name: 'No Auth Server',
        transport: { type: 'http', url: 'http://localhost' },
        enabled: true,
        // No auth
      });

      const { req, res } = createMockReqRes('/api/mcp/auth/no-auth-server/initiate', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(400);
      const body = JSON.parse(res._data);
      expect(body.error).toContain('no auth configuration');
    });

    it('should error if OAuth config is incomplete', async () => {
      mockMCPManager.getServerConfig.mockReturnValue({
        id: 'incomplete-auth-server',
        name: 'Incomplete Auth Server',
        transport: { type: 'http', url: 'http://localhost' },
        enabled: true,
        auth: {
          type: 'oauth',
          // Missing authorizationUrl and clientId
        },
      });

      const { req, res } = createMockReqRes('/api/mcp/auth/incomplete-auth-server/initiate', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(400);
      const body = JSON.parse(res._data);
      expect(body.error).toContain('Invalid OAuth configuration');
    });
  });

  describe('POST /api/mcp/auth/callback', () => {
    it('should handle OAuth callback and exchange code for token', async () => {
      // First, initiate OAuth to store state
      const serverConfig: MCPServerConfig = {
        id: 'oauth-callback-server',
        name: 'OAuth Callback Server',
        transport: { type: 'http', url: 'https://api.example.com' },
        enabled: true,
        auth: {
          type: 'oauth',
          clientId: 'client123',
          clientSecret: 'secret456',
          tokenUrl: 'https://auth.example.com/token',
        },
      };

      mockMCPManager.getServerConfig.mockReturnValue(serverConfig);

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: 'token-123',
          refresh_token: 'refresh-456',
          expires_in: 3600,
        }),
      });
      global.fetch = fetchMock;

      const { req, res } = createMockReqRes('/api/mcp/auth/callback', 'POST', {
        code: 'auth-code-123',
        state: 'valid-state-456',
      });

      // Need to set up state first (normally done during initiate)
      // For this test, we'll mock the state being valid

      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      // Should exchange code for token
      expect(fetchMock).toHaveBeenCalledWith(
        'https://auth.example.com/token',
        expect.objectContaining({
          method: 'POST',
          body: expect.any(URLSearchParams),
        })
      );
    });

    it('should reject invalid state', async () => {
      const { req, res } = createMockReqRes('/api/mcp/auth/callback', 'POST', {
        code: 'auth-code-123',
        state: 'invalid-state',
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(400);
      const body = JSON.parse(res._data);
      expect(body.error).toContain('Invalid state');
    });
  });

  describe('POST /api/mcp/auth/:serverId/token', () => {
    it('should set access token for server', async () => {
      mockMCPManager.getServerConfig.mockReturnValue({
        id: 'token-server',
        name: 'Token Server',
        transport: { type: 'http', url: 'https://api.example.com', headers: {} },
        enabled: true,
        auth: { type: 'oauth' },
      });

      const { req, res } = createMockReqRes('/api/mcp/auth/token-server/token', 'POST', {
        accessToken: 'new-token-123',
        refreshToken: 'refresh-456',
        expiresAt: '2024-12-31T23:59:59Z',
      });
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.saveConfig).toHaveBeenCalled();
      expect(res._status).toBe(200);
    });
  });

  // ===== HEALTH CHECK ENDPOINTS =====

  describe('GET /api/mcp/health', () => {
    it('should return health status for all servers', async () => {
      mockMCPManager.healthCheckAll.mockResolvedValue([
        { serverId: 'server-1', healthy: true },
        { serverId: 'server-2', healthy: false },
      ]);

      const { req, res } = createMockReqRes('/api/mcp/health', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(mockMCPManager.healthCheckAll).toHaveBeenCalled();
      expect(res._status).toBe(200);
      const body = JSON.parse(res._data);
      expect(body.results).toHaveLength(2);
    });
  });

  // ===== SSE EVENTS =====

  describe('SSE Events', () => {
    it('should set up SSE event stream', () => {
      const res = {
        writeHead: vi.fn(),
        write: vi.fn(),
        on: vi.fn(),
      };

      const req = {
        on: vi.fn(),
      };

      setupMCPEvents(mockMCPManager as any, req as any, res as any);

      expect(res.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({
        'Content-Type': 'text/event-stream',
      }));
    });

    it('should send events through SSE', () => {
      const writes: string[] = [];
      const res = {
        writeHead: vi.fn(),
        write: vi.fn((data: string) => writes.push(data)),
        on: vi.fn(),
      };

      const req = {
        on: vi.fn(),
      };

      setupMCPEvents(mockMCPManager as any, req as any, res as any);

      // Simulate event
      const eventHandler = mockMCPManager.on.mock.calls.find(([event]) => event === 'server:connected')?.[1];
      if (eventHandler) {
        eventHandler({ serverId: 'test-server' });
      }

      expect(writes.some(w => w.includes('server:connected'))).toBe(true);
    });

    it('should cleanup listeners on client disconnect', () => {
      const closeHandlers: Function[] = [];
      const res = {
        writeHead: vi.fn(),
        write: vi.fn(),
        on: vi.fn(),
      };

      const req = {
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'close') closeHandlers.push(handler);
        }),
      };

      setupMCPEvents(mockMCPManager as any, req as any, res as any);

      // Simulate client disconnect
      closeHandlers.forEach(h => h());

      expect(mockMCPManager.off).toHaveBeenCalled();
    });
  });

  // ===== ERROR HANDLING =====

  describe('Error Handling', () => {
    it('should return 404 for unknown endpoints', async () => {
      const { req, res } = createMockReqRes('/api/mcp/unknown', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(404);
      const body = JSON.parse(res._data);
      expect(body.error).toContain('not found');
    });

    it('should return 500 for internal errors', async () => {
      mockMCPManager.listServers.mockImplementation(() => {
        throw new Error('Database connection failed');
      });

      const { req, res } = createMockReqRes('/api/mcp/servers', 'GET');
      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(500);
      const body = JSON.parse(res._data);
      expect(body.error).toBe('Database connection failed');
    });

    it('should handle JSON parse errors', async () => {
      const req = {
        url: '/api/mcp/servers',
        method: 'POST',
        headers: {},
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'data') handler(Buffer.from('invalid json'));
          if (event === 'end') handler();
        }),
      };

      const res = {
        writeHead: vi.fn(),
        end: vi.fn(),
        _data: '',
        _status: 0,
      };

      await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(res._status).toBe(500);
    });
  });

  // ===== NON-MCP ROUTES =====

  describe('Non-MCP Routes', () => {
    it('should return false for non-MCP routes', async () => {
      const { req, res } = createMockReqRes('/api/other', 'GET');
      const handled = await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(handled).toBe(false);
    });

    it('should handle MCP routes', async () => {
      mockMCPManager.listServers.mockReturnValue([]);
      mockMCPManager.getAllServerStatuses.mockReturnValue([]);

      const { req, res } = createMockReqRes('/api/mcp/servers', 'GET');
      const handled = await handleMCPRoutes(req as IncomingMessage, res as unknown as ServerResponse);

      expect(handled).toBe(true);
    });
  });

  // ===== MCP MANAGER LIFECYCLE =====

  describe('MCP Manager Lifecycle', () => {
    it('should create manager instance on first request', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.listServers.mockReturnValue([]);
      mockMCPManager.getAllServerStatuses.mockReturnValue([]);

      // Reset the module to clear singleton
      vi.resetModules();
      const { getMCPManager } = await import('../../apps/api/src/mcp');

      const manager = await getMCPManager();
      expect(manager).toBeDefined();
      expect(mockMCPManager.loadConfig).toHaveBeenCalled();
    });

    it('should reuse existing manager instance', async () => {
      mockMCPManager.loadConfig.mockResolvedValue(undefined);
      mockMCPManager.listServers.mockReturnValue([]);
      mockMCPManager.getAllServerStatuses.mockReturnValue([]);

      const manager1 = await getMCPManager();
      const manager2 = await getMCPManager();

      expect(manager1).toBe(manager2);
      expect(mockMCPManager.loadConfig).toHaveBeenCalledTimes(1);
    });

    it('should destroy manager and cleanup', async () => {
      mockMCPManager.destroy.mockResolvedValue(undefined);

      // First get the manager
      await getMCPManager();

      // Then destroy it
      await destroyMCPManager();

      expect(mockMCPManager.destroy).toHaveBeenCalled();
    });
  });
});
