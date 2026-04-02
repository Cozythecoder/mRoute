/**
 * LSP Web API Tests
 *
 * Tests the web API endpoints for LSP:
 * - GET /api/lsp/servers - List all servers
 * - POST /api/lsp/servers - Register new server
 * - POST /api/lsp/servers/:id/start - Start server
 * - POST /api/lsp/servers/:id/stop - Stop server
 * - POST /api/lsp/initialize - Initialize server for workspace
 * - POST /api/lsp/hover - Get hover information
 * - POST /api/lsp/definition - Go to definition
 * - POST /api/lsp/references - Find references
 * - POST /api/lsp/didOpen - Open document
 * - POST /api/lsp/didChange - Change document
 * - POST /api/lsp/didClose - Close document
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock Nuxt's Nitro utilities
const mockGetMethod = vi.fn();
const mockGetRouterParam = vi.fn();
const mockReadBody = vi.fn();
const mockCreateError = vi.fn((args) => new Error(args.statusMessage));
const mockDefineEventHandler = vi.fn((handler) => handler);

global.defineEventHandler = mockDefineEventHandler;
global.getMethod = mockGetMethod;
global.getRouterParam = mockGetRouterParam;
global.readBody = mockReadBody;
global.createError = mockCreateError;

// Mock LSPManager
const mockLSPManager = {
  listServers: vi.fn(),
  registerServer: vi.fn(),
  startServer: vi.fn(),
  stopServer: vi.fn(),
  getServerStatus: vi.fn(),
  getAllServerStatuses: vi.fn(),
  openDocument: vi.fn(),
  changeDocument: vi.fn(),
  closeDocument: vi.fn(),
  getHover: vi.fn(),
  getDefinition: vi.fn(),
  getReferences: vi.fn(),
  getDiagnostics: vi.fn(),
  getCompletions: vi.fn(),
};

vi.mock('../../../packages/core/src/lsp/lsp-manager.js', () => ({
  LSPManager: vi.fn().mockImplementation(() => mockLSPManager),
}));

describe('LSP Web API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ============================================================================
  // GET /api/lsp/servers Tests
  // ============================================================================

  describe('GET /api/lsp/servers', () => {
    it('should return list of all LSP servers', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockLSPManager.getAllServerStatuses.mockReturnValue([
        {
          id: 'typescript',
          name: 'TypeScript Language Server',
          languageId: 'typescript',
          enabled: true,
          running: true,
          initialized: true,
          capabilities: { hoverProvider: true },
          documentCount: 5,
          pendingRequestCount: 0,
        },
        {
          id: 'python',
          name: 'Python Language Server',
          languageId: 'python',
          enabled: true,
          running: false,
          initialized: false,
          documentCount: 0,
          pendingRequestCount: 0,
        },
      ]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.servers).toBeInstanceOf(Array);
      expect(result.servers).toHaveLength(2);
      expect(result.count).toBe(2);
    });

    it('should return server details including capabilities', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockLSPManager.getAllServerStatuses.mockReturnValue([
        {
          id: 'typescript',
          name: 'TypeScript Language Server',
          languageId: 'typescript',
          enabled: true,
          running: true,
          initialized: true,
          capabilities: {
            hoverProvider: true,
            definitionProvider: true,
            completionProvider: { triggerCharacters: ['.', ':'] },
          },
          documentCount: 3,
          pendingRequestCount: 0,
        },
      ]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      const tsServer = result.servers[0];
      expect(tsServer.id).toBe('typescript');
      expect(tsServer.running).toBe(true);
      expect(tsServer.capabilities).toBeDefined();
      expect(tsServer.capabilities.hoverProvider).toBe(true);
    });

    it('should return 405 for non-GET methods', async () => {
      mockGetMethod.mockReturnValue('POST');

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Method not allowed');
      expect(mockCreateError).toHaveBeenCalledWith({
        statusCode: 405,
        statusMessage: 'Method not allowed',
      });
    });

    it('should handle empty server list', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockLSPManager.getAllServerStatuses.mockReturnValue([]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.servers).toEqual([]);
      expect(result.count).toBe(0);
    });
  });

  // ============================================================================
  // POST /api/lsp/servers Tests
  // ============================================================================

  describe('POST /api/lsp/servers', () => {
    it('should register new LSP server', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        id: 'custom-ts',
        name: 'Custom TypeScript Server',
        languageId: 'typescript',
        fileExtensions: ['.ts', '.tsx'],
        command: 'custom-ts-server',
        args: ['--stdio'],
        enabled: true,
        autoStart: false,
      });

      mockLSPManager.registerServer.mockResolvedValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.registerServer).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'custom-ts',
          command: 'custom-ts-server',
        })
      );
      expect(result.success).toBe(true);
      expect(result.server.id).toBe('custom-ts');
    });

    it('should return 400 for missing required fields', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        // Missing required fields like id, command
        name: 'Invalid Server',
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow();
      expect(mockCreateError).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 })
      );
    });

    it('should return 405 for non-POST methods', async () => {
      mockGetMethod.mockReturnValue('GET');

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Method not allowed');
    });

    it('should handle registration errors', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        id: 'test',
        name: 'Test',
        languageId: 'typescript',
        fileExtensions: ['.ts'],
        command: 'test-server',
        enabled: true,
        autoStart: false,
      });

      mockLSPManager.registerServer.mockRejectedValue(new Error('Registration failed'));

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/index.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Registration failed');
    });
  });

  // ============================================================================
  // POST /api/lsp/servers/:id/start Tests
  // ============================================================================

  describe('POST /api/lsp/servers/:id/start', () => {
    it('should start server successfully', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('typescript');
      mockReadBody.mockResolvedValue({ rootUri: 'file:///workspace' });

      mockLSPManager.startServer.mockResolvedValue({
        success: true,
      });

      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript Language Server',
        running: true,
        initialized: true,
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/start.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.startServer).toHaveBeenCalledWith('typescript', 'file:///workspace');
      expect(result.success).toBe(true);
      expect(result.server.running).toBe(true);
    });

    it('should return 404 for non-existent server', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('nonexistent');
      mockReadBody.mockResolvedValue({});

      mockLSPManager.startServer.mockResolvedValue({
        success: false,
        error: 'Server nonexistent not found',
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/start.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should return 400 for missing server ID', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/start.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Server ID required');
    });

    it('should handle start errors', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('typescript');
      mockReadBody.mockResolvedValue({});

      mockLSPManager.startServer.mockResolvedValue({
        success: false,
        error: 'Failed to spawn process',
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/start.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to spawn process');
    });
  });

  // ============================================================================
  // POST /api/lsp/servers/:id/stop Tests
  // ============================================================================

  describe('POST /api/lsp/servers/:id/stop', () => {
    it('should stop server successfully', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('typescript');

      mockLSPManager.stopServer.mockResolvedValue(undefined);
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        running: false,
        initialized: false,
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/stop.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.stopServer).toHaveBeenCalledWith('typescript');
      expect(result.success).toBe(true);
      expect(result.server.running).toBe(false);
    });

    it('should return 400 for missing server ID', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/stop.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Server ID required');
    });

    it('should handle stop errors gracefully', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('typescript');

      mockLSPManager.stopServer.mockRejectedValue(new Error('Stop failed'));

      const { default: handler } = await import('../../../apps/web/server/api/lsp/servers/[id]/stop.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Stop failed');
    });
  });

  // ============================================================================
  // POST /api/lsp/initialize Tests
  // ============================================================================

  describe('POST /api/lsp/initialize', () => {
    it('should initialize server with workspace', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        rootUri: 'file:///workspace/project',
      });

      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        running: true,
        initialized: true,
        capabilities: { hoverProvider: true },
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/initialize.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.serverId).toBe('typescript');
      expect(result.capabilities).toBeDefined();
    });

    it('should return 400 for missing server ID', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        rootUri: 'file:///workspace',
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/initialize.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Server ID required');
    });

    it('should return 404 for non-existent server', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'nonexistent',
        rootUri: 'file:///workspace',
      });

      mockLSPManager.getServerStatus.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/initialize.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('not found');
    });
  });

  // ============================================================================
  // POST /api/lsp/hover Tests
  // ============================================================================

  describe('POST /api/lsp/hover', () => {
    it('should return hover information', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getHover.mockResolvedValue({
        contents: {
          kind: 'markdown',
          value: '```typescript\nfunction add(a: number, b: number): number\n```',
        },
        range: {
          start: { line: 10, character: 5 },
          end: { line: 10, character: 8 },
        },
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/hover.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.getHover).toHaveBeenCalledWith('typescript', 'file:///test.ts', 10, 5);
      expect(result.hover).toBeDefined();
      expect(result.hover.contents).toBeDefined();
    });

    it('should return null for no hover info', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getHover.mockResolvedValue(null);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/hover.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.hover).toBeNull();
    });

    it('should return 400 for missing parameters', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        // Missing fileUri, line, character
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/hover.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow();
    });

    it('should handle hover errors', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getHover.mockRejectedValue(new Error('Server not initialized'));

      const { default: handler } = await import('../../../apps/web/server/api/lsp/hover.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Server not initialized');
    });
  });

  // ============================================================================
  // POST /api/lsp/definition Tests
  // ============================================================================

  describe('POST /api/lsp/definition', () => {
    it('should return definition locations', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getDefinition.mockResolvedValue([
        {
          uri: 'file:///definitions.ts',
          range: {
            start: { line: 20, character: 0 },
            end: { line: 20, character: 10 },
          },
        },
      ]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/definition.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.getDefinition).toHaveBeenCalledWith('typescript', 'file:///test.ts', 10, 5);
      expect(result.definitions).toBeInstanceOf(Array);
      expect(result.definitions).toHaveLength(1);
    });

    it('should return empty array for no definitions', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getDefinition.mockResolvedValue(null);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/definition.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.definitions).toEqual([]);
    });

    it('should return 400 for missing parameters', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        // Missing other params
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/definition.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow();
    });
  });

  // ============================================================================
  // POST /api/lsp/references Tests
  // ============================================================================

  describe('POST /api/lsp/references', () => {
    it('should return reference locations', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
        includeDeclaration: true,
      });

      mockLSPManager.getReferences.mockResolvedValue([
        { uri: 'file:///file1.ts', range: { start: { line: 5, character: 0 }, end: { line: 5, character: 5 } } },
        { uri: 'file:///file2.ts', range: { start: { line: 15, character: 0 }, end: { line: 15, character: 5 } } },
      ]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/references.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.getReferences).toHaveBeenCalledWith(
        'typescript',
        'file:///test.ts',
        10,
        5,
        true
      );
      expect(result.references).toHaveLength(2);
    });

    it('should default includeDeclaration to true', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
        // includeDeclaration not specified
      });

      mockLSPManager.getReferences.mockResolvedValue([]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/references.post.ts');
      const mockEvent = {};

      await handler(mockEvent);

      expect(mockLSPManager.getReferences).toHaveBeenCalledWith(
        'typescript',
        'file:///test.ts',
        10,
        5,
        true
      );
    });

    it('should return empty array for no references', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        line: 10,
        character: 5,
      });

      mockLSPManager.getReferences.mockResolvedValue(null);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/references.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.references).toEqual([]);
    });
  });

  // ============================================================================
  // Document Sync Tests
  // ============================================================================

  describe('Document Synchronization', () => {
    it('should handle didOpen', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        languageId: 'typescript',
        text: 'const x = 1;',
      });

      mockLSPManager.openDocument.mockResolvedValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/didOpen.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.openDocument).toHaveBeenCalledWith(
        'typescript',
        expect.objectContaining({
          uri: 'file:///test.ts',
          languageId: 'typescript',
          text: 'const x = 1;',
        })
      );
      expect(result.success).toBe(true);
    });

    it('should handle didChange', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
        version: 2,
        contentChanges: [{ text: 'const x = 2;' }],
      });

      mockLSPManager.changeDocument.mockResolvedValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/didChange.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.changeDocument).toHaveBeenCalledWith(
        'typescript',
        'file:///test.ts',
        2,
        [{ text: 'const x = 2;' }]
      );
      expect(result.success).toBe(true);
    });

    it('should handle didClose', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        serverId: 'typescript',
        fileUri: 'file:///test.ts',
      });

      mockLSPManager.closeDocument.mockResolvedValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/didClose.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(mockLSPManager.closeDocument).toHaveBeenCalledWith('typescript', 'file:///test.ts');
      expect(result.success).toBe(true);
    });

    it('should return 400 for missing server ID in didOpen', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockReadBody.mockResolvedValue({
        // Missing serverId
        fileUri: 'file:///test.ts',
        text: 'const x = 1;',
      });

      const { default: handler } = await import('../../../apps/web/server/api/lsp/didOpen.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Server ID required');
    });
  });

  // ============================================================================
  // GET /api/lsp/diagnostics Tests
  // ============================================================================

  describe('GET /api/lsp/diagnostics', () => {
    it('should return diagnostics for file', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockImplementation((event: unknown, name: string) => {
        if (name === 'serverId') return 'typescript';
        if (name === 'fileUri') return 'file%3A%2F%2F%2Ftest.ts';
        return undefined;
      });

      mockLSPManager.getDiagnostics.mockReturnValue([
        {
          range: { start: { line: 5, character: 10 }, end: { line: 5, character: 15 } },
          severity: 1,
          message: 'Type error',
        },
      ]);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/diagnostics/[serverId]/[fileUri].get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.diagnostics).toHaveLength(1);
      expect(result.uri).toBe('file:///test.ts');
    });

    it('should return empty array when no diagnostics', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockImplementation((event: unknown, name: string) => {
        if (name === 'serverId') return 'typescript';
        if (name === 'fileUri') return 'file%3A%2F%2F%2Ftest.ts';
        return undefined;
      });

      mockLSPManager.getDiagnostics.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/diagnostics/[serverId]/[fileUri].get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.diagnostics).toEqual([]);
    });

    it('should return 400 for missing parameters', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/lsp/diagnostics/[serverId]/[fileUri].get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow();
    });
  });
});
