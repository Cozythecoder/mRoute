/**
 * LSP Manager Tests
 *
 * Tests the LSPServerManager from mtool:
 * - Server discovery and initialization
 * - Multiple server management
 * - File extension mapping
 * - Request routing
 * - Server health checking
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock child_process
const mockSpawn = vi.fn();
const mockChildProcess = {
  stdout: { on: vi.fn(), pipe: vi.fn() },
  stderr: { on: vi.fn(), pipe: vi.fn() },
  stdin: { write: vi.fn(), on: vi.fn() },
  on: vi.fn(),
  once: vi.fn(),
  removeListener: vi.fn(),
  removeAllListeners: vi.fn(),
  kill: vi.fn(),
  pid: 12345,
  killed: false,
};

vi.mock('child_process', () => ({
  spawn: mockSpawn,
}));

// Mock vscode-jsonrpc
const mockMessageConnection = {
  onNotification: vi.fn(),
  onRequest: vi.fn(),
  sendRequest: vi.fn(),
  sendNotification: vi.fn(),
  onError: vi.fn(),
  onClose: vi.fn(),
  listen: vi.fn(),
  trace: vi.fn().mockResolvedValue(undefined),
  dispose: vi.fn(),
};

const mockCreateMessageConnection = vi.fn(() => mockMessageConnection);
const mockStreamMessageReader = vi.fn();
const mockStreamMessageWriter = vi.fn();

vi.mock('vscode-jsonrpc/node.js', () => ({
  createMessageConnection: mockCreateMessageConnection,
  StreamMessageReader: mockStreamMessageReader,
  StreamMessageWriter: mockStreamMessageWriter,
  Trace: { Verbose: 'Verbose' },
}));

// Mock config
const mockGetAllLspServers = vi.fn();

vi.mock('../../../mtool/src/services/lsp/config.js', () => ({
  getAllLspServers: mockGetAllLspServers,
}));

describe('LSP Server Manager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawn.mockReturnValue({ ...mockChildProcess });
    mockGetAllLspServers.mockResolvedValue({
      servers: {},
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ============================================================================
  // Initialization Tests
  // ============================================================================

  describe('Initialization', () => {
    it('should initialize with TypeScript server config', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: {
              '.ts': 'typescript',
              '.tsx': 'typescript',
              '.js': 'javascript',
              '.jsx': 'javascript',
            },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      expect(mockGetAllLspServers).toHaveBeenCalled();
    });

    it('should initialize with multiple server configs', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript', '.js': 'javascript' },
          },
          python: {
            command: 'pylsp',
            extensionToLanguage: { '.py': 'python' },
          },
          rust: {
            command: 'rust-analyzer',
            extensionToLanguage: { '.rs': 'rust' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Should have initialized without errors
      expect(mockGetAllLspServers).toHaveBeenCalled();
    });

    it('should handle missing command in server config', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          broken: {
            // Missing command
            extensionToLanguage: { '.broken': 'broken' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Should log error but not throw
      expect(mockGetAllLspServers).toHaveBeenCalled();
    });

    it('should handle missing extensionToLanguage in server config', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          broken: {
            command: 'broken-server',
            // Missing extensionToLanguage
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Should log error but not throw
      expect(mockGetAllLspServers).toHaveBeenCalled();
    });

    it('should skip servers with empty extensionToLanguage', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          empty: {
            command: 'empty-server',
            extensionToLanguage: {},
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Should log error but not throw
      expect(mockGetAllLspServers).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Server Discovery Tests
  // ============================================================================

  describe('Server Discovery', () => {
    it('should find TypeScript server for .ts files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.ts');
      expect(server).toBeDefined();
      expect(server?.name).toBe('typescript');
    });

    it('should find Python server for .py files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          python: {
            command: 'pylsp',
            extensionToLanguage: { '.py': 'python' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.py');
      expect(server).toBeDefined();
      expect(server?.name).toBe('python');
    });

    it('should find Rust server for .rs files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          rust: {
            command: 'rust-analyzer',
            extensionToLanguage: { '.rs': 'rust' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.rs');
      expect(server).toBeDefined();
      expect(server?.name).toBe('rust');
    });

    it('should find Go server for .go files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          go: {
            command: 'gopls',
            extensionToLanguage: { '.go': 'go' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.go');
      expect(server).toBeDefined();
      expect(server?.name).toBe('go');
    });

    it('should return undefined for unknown file extensions', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.unknown');
      expect(server).toBeUndefined();
    });

    it('should handle case-insensitive extensions', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Should handle both .TS and .ts
      const server1 = manager.getServerForFile('/path/to/file.TS');
      expect(server1).toBeDefined();

      const server2 = manager.getServerForFile('/path/to/file.ts');
      expect(server2).toBeDefined();
    });

    it('should use first server when multiple handle same extension', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          pylsp: {
            command: 'pylsp',
            extensionToLanguage: { '.py': 'python' },
          },
          pyright: {
            command: 'pyright-langserver',
            args: ['--stdio'],
            extensionToLanguage: { '.py': 'python' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = manager.getServerForFile('/path/to/file.py');
      expect(server).toBeDefined();
      // Should return the first one registered
      expect(server?.name).toBe('pylsp');
    });
  });

  // ============================================================================
  // Server Lifecycle Tests
  // ============================================================================

  describe('Server Lifecycle', () => {
    it('should start server on first request', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const server = await manager.ensureServerStarted('/path/to/file.ts');
      expect(server).toBeDefined();
      expect(mockSpawn).toHaveBeenCalledWith(
        'typescript-language-server',
        ['--stdio'],
        expect.any(Object)
      );
    });

    it('should reuse running server', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // First call starts server
      await manager.ensureServerStarted('/path/to/file.ts');
      const spawnCalls = mockSpawn.mock.calls.length;

      // Second call should reuse
      await manager.ensureServerStarted('/path/to/another.ts');
      expect(mockSpawn).toHaveBeenCalledTimes(spawnCalls);
    });

    it('should shutdown all servers', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
          python: {
            command: 'pylsp',
            extensionToLanguage: { '.py': 'python' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Start servers
      await manager.ensureServerStarted('/path/to/file.ts');
      await manager.ensureServerStarted('/path/to/file.py');

      // Shutdown
      await manager.shutdown();

      const allServers = manager.getAllServers();
      expect(allServers.size).toBe(0);
    });

    it('should handle shutdown errors gracefully', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();
      await manager.ensureServerStarted('/path/to/file.ts');

      // Make server.stop fail
      const servers = manager.getAllServers();
      const server = servers.get('typescript');
      if (server) {
        server.stop = vi.fn().mockRejectedValue(new Error('Stop failed'));
      }

      // Should throw with error details
      await expect(manager.shutdown()).rejects.toThrow('Failed to stop');
    });
  });

  // ============================================================================
  // Request Routing Tests
  // ============================================================================

  describe('Request Routing', () => {
    it('should route request to correct server', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Mock successful server response
      mockMessageConnection.sendRequest.mockResolvedValue({
        contents: { kind: 'markdown', value: 'Type information' },
      });

      const result = await manager.sendRequest('/path/to/file.ts', 'textDocument/hover', {
        textDocument: { uri: 'file:///path/to/file.ts' },
        position: { line: 0, character: 0 },
      });

      expect(result).toBeDefined();
      expect(mockMessageConnection.sendRequest).toHaveBeenCalledWith(
        'textDocument/hover',
        expect.any(Object)
      );
    });

    it('should return undefined for unsupported file types', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      const result = await manager.sendRequest('/path/to/file.unknown', 'textDocument/hover', {});
      expect(result).toBeUndefined();
    });

    it('should throw error when server fails to start', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'nonexistent-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      mockSpawn.mockImplementation(() => {
        const proc = { ...mockChildProcess };
        // Simulate spawn error
        setTimeout(() => {
          const errorHandler = proc.once.mock.calls.find((call: any[]) => call[0] === 'error')?.[1];
          if (errorHandler) {
            errorHandler(new Error('ENOENT'));
          }
        }, 0);
        return proc;
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      await expect(manager.sendRequest('/path/to/file.ts', 'textDocument/hover', {}))
        .rejects.toThrow();
    });
  });

  // ============================================================================
  // File Sync Tests
  // ============================================================================

  describe('File Synchronization', () => {
    it('should send didOpen notification', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      await manager.openFile('/path/to/file.ts', 'const x = 1;');

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'textDocument/didOpen',
        expect.objectContaining({
          textDocument: expect.objectContaining({
            languageId: 'typescript',
            text: 'const x = 1;',
          }),
        })
      );
    });

    it('should send didChange notification', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // First open the file
      await manager.openFile('/path/to/file.ts', 'const x = 1;');

      // Then change it
      await manager.changeFile('/path/to/file.ts', 'const x = 2;');

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'textDocument/didChange',
        expect.objectContaining({
          contentChanges: [{ text: 'const x = 2;' }],
        })
      );
    });

    it('should open file before didChange if not already open', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Change without prior open
      await manager.changeFile('/path/to/file.ts', 'const x = 1;');

      // Should have sent didOpen first
      const calls = mockMessageConnection.sendNotification.mock.calls;
      const didOpenCall = calls.find((call: any[]) => call[0] === 'textDocument/didOpen');
      expect(didOpenCall).toBeDefined();
    });

    it('should send didSave notification', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();
      await manager.ensureServerStarted('/path/to/file.ts');

      await manager.saveFile('/path/to/file.ts');

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'textDocument/didSave',
        expect.any(Object)
      );
    });

    it('should send didClose notification', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Open then close
      await manager.openFile('/path/to/file.ts', 'const x = 1;');
      await manager.closeFile('/path/to/file.ts');

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'textDocument/didClose',
        expect.any(Object)
      );
    });

    it('should skip didOpen for already open files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Open twice
      await manager.openFile('/path/to/file.ts', 'const x = 1;');
      await manager.openFile('/path/to/file.ts', 'const x = 1;');

      // Should only have one didOpen
      const didOpenCalls = mockMessageConnection.sendNotification.mock.calls.filter(
        (call: any[]) => call[0] === 'textDocument/didOpen'
      );
      expect(didOpenCalls).toHaveLength(1);
    });

    it('should track open files', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      expect(manager.isFileOpen('/path/to/file.ts')).toBe(false);

      await manager.openFile('/path/to/file.ts', 'const x = 1;');
      expect(manager.isFileOpen('/path/to/file.ts')).toBe(true);

      await manager.closeFile('/path/to/file.ts');
      expect(manager.isFileOpen('/path/to/file.ts')).toBe(false);
    });
  });

  // ============================================================================
  // Event Handler Tests
  // ============================================================================

  describe('Event Handlers', () => {
    it('should register workspace/configuration handler', async () => {
      const { createLSPServerManager } = await import('../../../mtool/src/services/lsp/LSPServerManager.js');

      mockGetAllLspServers.mockResolvedValue({
        servers: {
          typescript: {
            command: 'typescript-language-server',
            args: ['--stdio'],
            extensionToLanguage: { '.ts': 'typescript' },
          },
        },
      });

      const manager = createLSPServerManager();
      await manager.initialize();

      // Server instance should have onRequest called for workspace/configuration
      // This is done during initialization
      expect(mockMessageConnection.onRequest).toHaveBeenCalledWith(
        'workspace/configuration',
        expect.any(Function)
      );
    });
  });
});
