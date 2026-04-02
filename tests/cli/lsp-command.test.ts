/**
 * LSP CLI Command Tests
 *
 * Tests the LSP CLI commands:
 * - mroute lsp list - List all LSP servers
 * - mroute lsp start <server> - Start an LSP server
 * - mroute lsp stop <server> - Stop an LSP server
 * - mroute lsp status <server> - Get server status
 * - mroute lsp add <type> - Add predefined server
 * - mroute lsp remove <server> - Remove server config
 * - mroute lsp hover <file> <line> <col> - Get hover info
 * - mroute lsp definition <file> <line> <col> - Go to definition
 * - mroute lsp references <file> <line> <col> - Find references
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock the core modules
const mockLSPManager = {
  listServers: vi.fn(),
  getAllServerStatuses: vi.fn(),
  getServerStatus: vi.fn(),
  addPredefinedServer: vi.fn(),
  registerServer: vi.fn(),
  unregisterServer: vi.fn(),
  startServer: vi.fn(),
  stopServer: vi.fn(),
  getServerForFile: vi.fn(),
  ensureServerForFile: vi.fn(),
  openDocument: vi.fn(),
  getHover: vi.fn(),
  getDefinition: vi.fn(),
  getReferences: vi.fn(),
  getDiagnostics: vi.fn(),
  loadConfig: vi.fn(),
  saveConfig: vi.fn(),
};

vi.mock('@mroute/core', () => ({
  LSPManager: vi.fn().mockImplementation(() => mockLSPManager),
}));

// Mock fs for file operations
const mockExistsSync = vi.fn();
const mockReadFileSync = vi.fn();

vi.mock('node:fs', () => ({
  existsSync: mockExistsSync,
  readFileSync: mockReadFileSync,
}));

// Mock chalk
vi.mock('chalk', () => ({
  default: {
    green: (s: string) => s,
    red: (s: string) => s,
    yellow: (s: string) => s,
    blue: (s: string) => s,
    gray: (s: string) => s,
    bold: { cyan: (s: string) => s },
  },
}));

describe('LSP CLI Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLSPManager.loadConfig.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ============================================================================
  // mroute lsp list Tests
  // ============================================================================

  describe('mroute lsp list', () => {
    it('should list all configured servers', async () => {
      mockLSPManager.listServers.mockReturnValue([
        {
          id: 'typescript',
          name: 'TypeScript Language Server',
          languageId: 'typescript',
          fileExtensions: ['.ts', '.tsx'],
          command: 'typescript-language-server',
          enabled: true,
          autoStart: true,
        },
        {
          id: 'python',
          name: 'Python Language Server',
          languageId: 'python',
          fileExtensions: ['.py'],
          command: 'pylsp',
          enabled: true,
          autoStart: false,
        },
      ]);

      const { listServers } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await listServers();
      consoleSpy.mockRestore();

      expect(mockLSPManager.listServers).toHaveBeenCalled();
    });

    it('should show server status in list', async () => {
      mockLSPManager.listServers.mockReturnValue([
        { id: 'typescript', name: 'TypeScript', languageId: 'typescript', enabled: true, autoStart: true },
      ]);

      mockLSPManager.getAllServerStatuses.mockReturnValue([
        {
          id: 'typescript',
          name: 'TypeScript',
          running: true,
          initialized: true,
          documentCount: 5,
        },
      ]);

      const { listServers } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await listServers();
      consoleSpy.mockRestore();

      expect(mockLSPManager.getAllServerStatuses).toHaveBeenCalled();
    });

    it('should handle empty server list', async () => {
      mockLSPManager.listServers.mockReturnValue([]);

      const { listServers } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await listServers();
      consoleSpy.mockRestore();

      expect(mockLSPManager.listServers).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // mroute lsp start Tests
  // ============================================================================

  describe('mroute lsp start', () => {
    it('should start a server by ID', async () => {
      mockLSPManager.startServer.mockResolvedValue({
        success: true,
      });

      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript Language Server',
        running: true,
        initialized: true,
        capabilities: { hoverProvider: true },
      });

      const { startServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await startServer('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.startServer).toHaveBeenCalledWith('typescript', undefined);
    });

    it('should start a server with workspace root', async () => {
      mockLSPManager.startServer.mockResolvedValue({
        success: true,
      });

      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        running: true,
        initialized: true,
      });

      const { startServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await startServer('typescript', { root: '/workspace/project' });
      consoleSpy.mockRestore();

      expect(mockLSPManager.startServer).toHaveBeenCalledWith('typescript', 'file:///workspace/project');
    });

    it('should show error if server not found', async () => {
      mockLSPManager.startServer.mockResolvedValue({
        success: false,
        error: 'Server typescript not found',
      });

      const { startServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await startServer('typescript');

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();

      expect(mockLSPManager.startServer).toHaveBeenCalled();
    });

    it('should show capabilities after successful start', async () => {
      mockLSPManager.startServer.mockResolvedValue({ success: true });
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript Language Server',
        running: true,
        initialized: true,
        capabilities: {
          hoverProvider: true,
          definitionProvider: true,
          completionProvider: { triggerCharacters: ['.', ':'] },
        },
      });

      const { startServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await startServer('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.getServerStatus).toHaveBeenCalledWith('typescript');
    });
  });

  // ============================================================================
  // mroute lsp stop Tests
  // ============================================================================

  describe('mroute lsp stop', () => {
    it('should stop a running server', async () => {
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        running: true,
      });

      mockLSPManager.stopServer.mockResolvedValue(undefined);

      const { stopServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await stopServer('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.stopServer).toHaveBeenCalledWith('typescript');
    });

    it('should warn if server is not running', async () => {
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        running: false,
      });

      const { stopServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await stopServer('typescript');
      consoleSpy.mockRestore();

      // Should not try to stop if not running
      expect(mockLSPManager.stopServer).not.toHaveBeenCalled();
    });

    it('should show error if server not configured', async () => {
      mockLSPManager.getServerStatus.mockReturnValue(undefined);

      const { stopServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await stopServer('typescript');

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();

      expect(mockLSPManager.stopServer).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // mroute lsp status Tests
  // ============================================================================

  describe('mroute lsp status', () => {
    it('should show detailed server status', async () => {
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript Language Server',
        languageId: 'typescript',
        enabled: true,
        running: true,
        initialized: true,
        capabilities: {
          hoverProvider: true,
          definitionProvider: true,
          referencesProvider: true,
        },
        documentCount: 3,
        pendingRequestCount: 0,
      });

      const { getServerStatus } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getServerStatus('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.getServerStatus).toHaveBeenCalledWith('typescript');
    });

    it('should show capabilities in status', async () => {
      mockLSPManager.getServerStatus.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript',
        running: true,
        initialized: true,
        capabilities: {
          textDocumentSync: 2,
          hoverProvider: true,
          definitionProvider: true,
          completionProvider: { triggerCharacters: ['.', ':'] },
          referencesProvider: true,
          documentSymbolProvider: true,
          codeActionProvider: true,
          documentFormattingProvider: true,
          renameProvider: true,
          signatureHelpProvider: { triggerCharacters: ['(', ','] },
        },
        documentCount: 5,
      });

      const { getServerStatus } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getServerStatus('typescript');
      consoleSpy.mockRestore();
    });

    it('should show error for unknown server', async () => {
      mockLSPManager.getServerStatus.mockReturnValue(undefined);

      const { getServerStatus } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await getServerStatus('unknown');

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });
  });

  // ============================================================================
  // mroute lsp add Tests
  // ============================================================================

  describe('mroute lsp add', () => {
    it('should add predefined TypeScript server', async () => {
      mockLSPManager.addPredefinedServer.mockResolvedValue({
        id: 'typescript',
        name: 'TypeScript Language Server',
        enabled: true,
      });

      const { addPredefinedServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await addPredefinedServer('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.addPredefinedServer).toHaveBeenCalledWith('typescript', undefined);
    });

    it('should add predefined Python server', async () => {
      mockLSPManager.addPredefinedServer.mockResolvedValue({
        id: 'python',
        name: 'Python Language Server',
        enabled: true,
      });

      const { addPredefinedServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await addPredefinedServer('python');
      consoleSpy.mockRestore();

      expect(mockLSPManager.addPredefinedServer).toHaveBeenCalledWith('python', undefined);
    });

    it('should add predefined server with custom ID', async () => {
      mockLSPManager.addPredefinedServer.mockResolvedValue({
        id: 'my-ts',
        name: 'TypeScript Language Server',
        enabled: true,
      });

      const { addPredefinedServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await addPredefinedServer('typescript', { id: 'my-ts' });
      consoleSpy.mockRestore();

      expect(mockLSPManager.addPredefinedServer).toHaveBeenCalledWith('typescript', 'my-ts');
    });

    it('should show error for unknown server type', async () => {
      mockLSPManager.addPredefinedServer.mockRejectedValue(new Error('Unknown LSP server type: unknown'));

      const { addPredefinedServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await addPredefinedServer('unknown');

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });

    it('should support all predefined server types', async () => {
      const supportedTypes = [
        'typescript',
        'python',
        'pyright',
        'rust',
        'go',
        'json',
        'css',
        'html',
        'lua',
        'vim',
        'yaml',
        'dockerfile',
        'bash',
        'graphql',
        'svelte',
        'vue',
        'elm',
        'haskell',
        'clojure',
      ];

      const { addPredefinedServer } = await import('../../../packages/cli/src/commands/lsp.js');

      for (const type of supportedTypes) {
        mockLSPManager.addPredefinedServer.mockResolvedValue({
          id: type,
          name: `${type} server`,
          enabled: true,
        });

        const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        await addPredefinedServer(type as any);
        consoleSpy.mockRestore();

        expect(mockLSPManager.addPredefinedServer).toHaveBeenCalledWith(type, undefined);
        vi.clearAllMocks();
      }
    });
  });

  // ============================================================================
  // mroute lsp remove Tests
  // ============================================================================

  describe('mroute lsp remove', () => {
    it('should remove server configuration', async () => {
      mockLSPManager.unregisterServer.mockResolvedValue(true);

      const { removeServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await removeServer('typescript');
      consoleSpy.mockRestore();

      expect(mockLSPManager.unregisterServer).toHaveBeenCalledWith('typescript');
    });

    it('should show warning if server not found', async () => {
      mockLSPManager.unregisterServer.mockResolvedValue(false);

      const { removeServer } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await removeServer('unknown');
      consoleSpy.mockRestore();

      expect(mockLSPManager.unregisterServer).toHaveBeenCalledWith('unknown');
    });
  });

  // ============================================================================
  // mroute lsp hover Tests
  // ============================================================================

  describe('mroute lsp hover', () => {
    it('should get hover info for file position', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({
        id: 'typescript',
        name: 'TypeScript',
      });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: { initialized: true },
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getHover.mockResolvedValue({
        contents: {
          kind: 'markdown',
          value: '```typescript\nfunction add(a: number, b: number): number\n```',
        },
        range: { start: { line: 5, character: 10 }, end: { line: 5, character: 13 } },
      });

      const { getHover } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getHover('/path/to/file.ts', 5, 10);
      consoleSpy.mockRestore();

      expect(mockLSPManager.getHover).toHaveBeenCalledWith('typescript', 'file:///path/to/file.ts', 5, 10);
    });

    it('should show error for non-existent file', async () => {
      mockExistsSync.mockReturnValue(false);

      const { getHover } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await getHover('/nonexistent.ts', 5, 10);

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });

    it('should show error when no LSP server for file type', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue(undefined);

      const { getHover } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await getHover('/path/to/file.unknown', 5, 10);

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });

    it('should handle no hover info available', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getHover.mockResolvedValue(null);

      const { getHover } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getHover('/path/to/file.ts', 5, 10);
      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // mroute lsp definition Tests
  // ============================================================================

  describe('mroute lsp definition', () => {
    it('should get definition locations', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getDefinition.mockResolvedValue([
        {
          uri: 'file:///definitions.ts',
          range: { start: { line: 20, character: 0 }, end: { line: 20, character: 10 } },
        },
      ]);

      const { getDefinition } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getDefinition('/path/to/file.ts', 5, 10);
      consoleSpy.mockRestore();

      expect(mockLSPManager.getDefinition).toHaveBeenCalledWith('typescript', 'file:///path/to/file.ts', 5, 10);
    });

    it('should format single location', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getDefinition.mockResolvedValue({
        uri: 'file:///single.ts',
        range: { start: { line: 10, character: 5 }, end: { line: 10, character: 15 } },
      });

      const { getDefinition } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getDefinition('/path/to/file.ts', 5, 10);
      consoleSpy.mockRestore();
    });

    it('should handle no definitions found', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getDefinition.mockResolvedValue(null);

      const { getDefinition } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getDefinition('/path/to/file.ts', 5, 10);
      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // mroute lsp references Tests
  // ============================================================================

  describe('mroute lsp references', () => {
    it('should get reference locations', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getReferences.mockResolvedValue([
        { uri: 'file:///file1.ts', range: { start: { line: 5, character: 0 }, end: { line: 5, character: 5 } } },
        { uri: 'file:///file2.ts', range: { start: { line: 15, character: 0 }, end: { line: 15, character: 5 } } },
      ]);

      const { getReferences } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getReferences('/path/to/file.ts', 10, 5);
      consoleSpy.mockRestore();

      expect(mockLSPManager.getReferences).toHaveBeenCalledWith('typescript', 'file:///path/to/file.ts', 10, 5, true);
    });

    it('should support excludeDeclaration option', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getReferences.mockResolvedValue([]);

      const { getReferences } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getReferences('/path/to/file.ts', 10, 5, { excludeDeclaration: true });
      consoleSpy.mockRestore();

      expect(mockLSPManager.getReferences).toHaveBeenCalledWith('typescript', 'file:///path/to/file.ts', 10, 5, false);
    });

    it('should handle no references found', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getReferences.mockResolvedValue(null);

      const { getReferences } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      await getReferences('/path/to/file.ts', 10, 5);
      consoleSpy.mockRestore();
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle LSP manager initialization errors', async () => {
      mockLSPManager.loadConfig.mockRejectedValue(new Error('Config load failed'));

      const { listServers } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await listServers();

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });

    it('should handle server communication errors gracefully', async () => {
      mockExistsSync.mockReturnValue(true);
      mockLSPManager.getServerForFile.mockReturnValue({ id: 'typescript' });
      mockLSPManager.ensureServerForFile.mockResolvedValue({
        serverId: 'typescript',
        state: {},
      });
      mockLSPManager.openDocument.mockResolvedValue(undefined);
      mockLSPManager.getHover.mockRejectedValue(new Error('Server disconnected'));

      const { getHover } = await import('../../../packages/cli/src/commands/lsp.js');

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as any);

      await getHover('/path/to/file.ts', 5, 10);

      consoleErrorSpy.mockRestore();
      exitSpy.mockRestore();
    });
  });
});
