/**
 * LSP Client Tests
 *
 * Tests the LSPClient from mtool:
 * - Client connection and initialization
 * - Message protocol (JSON-RPC)
 * - Request/notification handling
 * - Server crash handling
 * - Event handling
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock child_process
const mockSpawn = vi.fn();
const mockChildProcess = {
  stdout: { on: vi.fn(), pipe: vi.fn() },
  stderr: { on: vi.fn(), pipe: vi.fn() },
  stdin: { write: vi.fn(), on: vi.fn(), removeAllListeners: vi.fn() },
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
  Trace: { Verbose: 'Verbose', Messages: 'Messages', Off: 'Off' },
}));

describe('LSP Client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSpawn.mockReturnValue({ ...mockChildProcess });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ============================================================================
  // Connection Tests
  // ============================================================================

  describe('Connection', () => {
    it('should start LSP server process', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockSpawn).toHaveBeenCalledWith(
        'typescript-language-server',
        ['--stdio'],
        expect.objectContaining({
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        })
      );
    });

    it('should create JSON-RPC connection', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockCreateMessageConnection).toHaveBeenCalled();
      expect(mockStreamMessageReader).toHaveBeenCalled();
      expect(mockStreamMessageWriter).toHaveBeenCalled();
    });

    it('should wait for process spawn before using streams', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      let spawnResolver: () => void;
      const spawnPromise = new Promise<void>((resolve) => {
        spawnResolver = resolve;
      });

      mockSpawn.mockImplementation(() => {
        const proc = { ...mockChildProcess };
        // Delay spawn event
        setTimeout(() => {
          const spawnHandler = proc.once.mock.calls.find((call: any[]) => call[0] === 'spawn')?.[1];
          if (spawnHandler) {
            spawnHandler();
            spawnResolver();
          }
        }, 10);
        return proc;
      });

      const client = createLSPClient('typescript');
      const startPromise = client.start('typescript-language-server', ['--stdio']);

      await spawnPromise;
      await startPromise;

      expect(mockCreateMessageConnection).toHaveBeenCalled();
    });

    it('should handle spawn errors', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockSpawn.mockImplementation(() => {
        const proc = { ...mockChildProcess };
        setTimeout(() => {
          const errorHandler = proc.once.mock.calls.find((call: any[]) => call[0] === 'error')?.[1];
          if (errorHandler) {
            errorHandler(new Error('ENOENT: command not found'));
          }
        }, 0);
        return proc;
      });

      const client = createLSPClient('typescript');
      await expect(
        client.start('nonexistent-server', [])
      ).rejects.toThrow('ENOENT');
    });

    it('should set up stderr handler for logging', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      // Verify stderr handler was registered
      expect(mockChildProcess.stderr.on).toHaveBeenCalledWith('data', expect.any(Function));
    });

    it('should set up error handlers', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockChildProcess.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockChildProcess.on).toHaveBeenCalledWith('exit', expect.any(Function));
      expect(mockChildProcess.stdin.on).toHaveBeenCalledWith('error', expect.any(Function));
    });
  });

  // ============================================================================
  // Initialization Tests
  // ============================================================================

  describe('Initialization', () => {
    it('should send initialize request', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({
        capabilities: {
          textDocumentSync: 1,
          hoverProvider: true,
        },
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      const result = await client.initialize({
        processId: process.pid,
        rootUri: 'file:///workspace',
        capabilities: {},
      });

      expect(mockMessageConnection.sendRequest).toHaveBeenCalledWith(
        'initialize',
        expect.objectContaining({
          processId: process.pid,
          rootUri: 'file:///workspace',
        })
      );

      expect(result.capabilities).toBeDefined();
      expect(client.capabilities).toBeDefined();
      expect(client.isInitialized).toBe(true);
    });

    it('should send initialized notification after initialize', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({
        capabilities: {},
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      await client.initialize({
        processId: process.pid,
        rootUri: null,
        capabilities: {},
      });

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'initialized',
        {}
      );
    });

    it('should store server capabilities', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const capabilities = {
        textDocumentSync: 2,
        hoverProvider: true,
        completionProvider: {
          triggerCharacters: ['.', ':'],
        },
        definitionProvider: true,
        referencesProvider: true,
      };

      mockMessageConnection.sendRequest.mockResolvedValue({ capabilities });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      await client.initialize({
        processId: process.pid,
        rootUri: null,
        capabilities: {},
      });

      expect(client.capabilities).toEqual(capabilities);
    });

    it('should throw if initialize called before start', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');

      await expect(
        client.initialize({
          processId: process.pid,
          rootUri: null,
          capabilities: {},
        })
      ).rejects.toThrow('LSP client not started');
    });
  });

  // ============================================================================
  // Request/Notification Tests
  // ============================================================================

  describe('Requests and Notifications', () => {
    it('should send request to server', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockImplementation((method: string) => {
        if (method === 'initialize') {
          return Promise.resolve({ capabilities: {} });
        }
        if (method === 'textDocument/hover') {
          return Promise.resolve({
            contents: { kind: 'markdown', value: 'Hover info' },
          });
        }
        return Promise.resolve(null);
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      const result = await client.sendRequest('textDocument/hover', {
        textDocument: { uri: 'file:///test.ts' },
        position: { line: 0, character: 0 },
      });

      expect(mockMessageConnection.sendRequest).toHaveBeenCalledWith(
        'textDocument/hover',
        expect.any(Object)
      );
      expect(result).toEqual({
        contents: { kind: 'markdown', value: 'Hover info' },
      });
    });

    it('should send notification to server', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({ capabilities: {} });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      await client.sendNotification('textDocument/didOpen', {
        textDocument: {
          uri: 'file:///test.ts',
          languageId: 'typescript',
          version: 1,
          text: 'const x = 1;',
        },
      });

      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith(
        'textDocument/didOpen',
        expect.any(Object)
      );
    });

    it('should throw if request sent before initialization', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      // Don't initialize
      await expect(
        client.sendRequest('textDocument/hover', {})
      ).rejects.toThrow('LSP server not initialized');
    });

    it('should throw if start failed', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      // Create a client with simulated start failure
      const client = createLSPClient('typescript');

      // Simulate connection error by triggering error handler
      mockMessageConnection.onError.mockImplementation((handler: (args: [Error]) => void) => {
        handler([new Error('Connection failed')]);
      });

      await client.start('typescript-language-server', ['--stdio']);

      await expect(
        client.initialize({ processId: process.pid, rootUri: null, capabilities: {} })
      ).rejects.toThrow();
    });
  });

  // ============================================================================
  // Event Handler Tests
  // ============================================================================

  describe('Event Handlers', () => {
    it('should register notification handler', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      const handler = vi.fn();
      client.onNotification('textDocument/publishDiagnostics', handler);

      expect(mockMessageConnection.onNotification).toHaveBeenCalledWith(
        'textDocument/publishDiagnostics',
        handler
      );
    });

    it('should register request handler', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      const handler = vi.fn();
      client.onRequest('workspace/configuration', handler);

      expect(mockMessageConnection.onRequest).toHaveBeenCalledWith(
        'workspace/configuration',
        handler
      );
    });

    it('should queue notification handlers before connection ready', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');

      // Register handler before start
      const handler = vi.fn();
      client.onNotification('textDocument/publishDiagnostics', handler);

      // Start should apply queued handlers
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockMessageConnection.onNotification).toHaveBeenCalledWith(
        'textDocument/publishDiagnostics',
        handler
      );
    });

    it('should queue request handlers before connection ready', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');

      // Register handler before start
      const handler = vi.fn();
      client.onRequest('workspace/configuration', handler);

      // Start should apply queued handlers
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockMessageConnection.onRequest).toHaveBeenCalledWith(
        'workspace/configuration',
        handler
      );
    });

    it('should receive diagnostics notification', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      let registeredHandler: ((params: unknown) => void) | undefined;
      mockMessageConnection.onNotification.mockImplementation((method: string, handler: (params: unknown) => void) => {
        if (method === 'textDocument/publishDiagnostics') {
          registeredHandler = handler;
        }
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      const diagnosticsHandler = vi.fn();
      client.onNotification('textDocument/publishDiagnostics', diagnosticsHandler);

      // Simulate receiving diagnostics
      if (registeredHandler) {
        registeredHandler({
          uri: 'file:///test.ts',
          diagnostics: [
            {
              range: {
                start: { line: 0, character: 0 },
                end: { line: 0, character: 5 },
              },
              severity: 1,
              message: 'Type error',
            },
          ],
        });
      }

      expect(diagnosticsHandler).toHaveBeenCalledWith({
        uri: 'file:///test.ts',
        diagnostics: expect.any(Array),
      });
    });
  });

  // ============================================================================
  // Server Crash Tests
  // ============================================================================

  describe('Server Crash Handling', () => {
    it('should handle server crash with non-zero exit code', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const onCrash = vi.fn();
      const client = createLSPClient('typescript', onCrash);

      mockMessageConnection.sendRequest.mockResolvedValue({ capabilities: {} });

      let exitHandler: ((code: number | null, signal: string | null) => void) | undefined;
      mockChildProcess.on.mockImplementation((event: string, handler: (code: number | null, signal: string | null) => void) => {
        if (event === 'exit') {
          exitHandler = handler;
        }
      });

      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      // Simulate crash
      if (exitHandler) {
        exitHandler(1, null);
      }

      expect(onCrash).toHaveBeenCalledWith(expect.any(Error));
      expect(client.isInitialized).toBe(false);
    });

    it('should not trigger crash handler for normal exit during stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const onCrash = vi.fn();
      const client = createLSPClient('typescript', onCrash);

      mockMessageConnection.sendRequest.mockImplementation((method: string) => {
        if (method === 'initialize') {
          return Promise.resolve({ capabilities: {} });
        }
        if (method === 'shutdown') {
          return Promise.resolve(null);
        }
        return Promise.resolve(null);
      });

      let exitHandler: ((code: number | null, signal: string | null) => void) | undefined;
      mockChildProcess.on.mockImplementation((event: string, handler: (code: number | null, signal: string | null) => void) => {
        if (event === 'exit') {
          exitHandler = handler;
        }
      });

      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      // Stop the client (sets isStopping flag)
      const stopPromise = client.stop();

      // Simulate normal exit during stop
      if (exitHandler) {
        exitHandler(0, null);
      }

      await stopPromise;

      // Should not trigger crash handler
      expect(onCrash).not.toHaveBeenCalled();
    });

    it('should handle connection errors', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');

      let errorHandler: ((args: [Error]) => void) | undefined;
      mockMessageConnection.onError.mockImplementation((handler: (args: [Error]) => void) => {
        errorHandler = handler;
      });

      await client.start('typescript-language-server', ['--stdio']);

      // Simulate connection error
      if (errorHandler) {
        errorHandler([new Error('Connection lost')]);
      }

      // Should have marked start as failed
      await expect(
        client.initialize({ processId: process.pid, rootUri: null, capabilities: {} })
      ).rejects.toThrow();
    });
  });

  // ============================================================================
  // Stop/Cleanup Tests
  // ============================================================================

  describe('Stop and Cleanup', () => {
    it('should send shutdown request and exit notification', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockImplementation((method: string) => {
        if (method === 'initialize') {
          return Promise.resolve({ capabilities: {} });
        }
        if (method === 'shutdown') {
          return Promise.resolve(null);
        }
        return Promise.resolve(null);
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      await client.stop();

      expect(mockMessageConnection.sendRequest).toHaveBeenCalledWith('shutdown', {});
      expect(mockMessageConnection.sendNotification).toHaveBeenCalledWith('exit', {});
    });

    it('should dispose connection on stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({});

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      await client.stop();

      expect(mockMessageConnection.dispose).toHaveBeenCalled();
    });

    it('should kill process on stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({});

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      await client.stop();

      expect(mockChildProcess.kill).toHaveBeenCalled();
    });

    it('should remove event listeners on stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({});

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      await client.stop();

      expect(mockChildProcess.removeAllListeners).toHaveBeenCalledWith('error');
      expect(mockChildProcess.removeAllListeners).toHaveBeenCalledWith('exit');
    });

    it('should reset state on stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({ capabilities: {} });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      expect(client.isInitialized).toBe(true);
      expect(client.capabilities).toBeDefined();

      await client.stop();

      expect(client.isInitialized).toBe(false);
      expect(client.capabilities).toBeUndefined();
    });

    it('should handle stop errors gracefully', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockImplementation((method: string) => {
        if (method === 'initialize') {
          return Promise.resolve({ capabilities: {} });
        }
        if (method === 'shutdown') {
          return Promise.reject(new Error('Shutdown failed'));
        }
        return Promise.resolve(null);
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      // Stop should throw but still cleanup
      await expect(client.stop()).rejects.toThrow('Shutdown failed');

      // Should still have cleaned up
      expect(mockMessageConnection.dispose).toHaveBeenCalled();
      expect(mockChildProcess.kill).toHaveBeenCalled();
    });

    it('should handle process already dead on stop', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.sendRequest.mockResolvedValue({});
      mockChildProcess.kill.mockImplementation(() => {
        throw new Error('Process already dead');
      });

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);
      await client.initialize({ processId: process.pid, rootUri: null, capabilities: {} });

      // Should not throw even if kill fails
      await expect(client.stop()).resolves.not.toThrow();
    });
  });

  // ============================================================================
  // Protocol Tracing Tests
  // ============================================================================

  describe('Protocol Tracing', () => {
    it('should enable protocol tracing', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      const client = createLSPClient('typescript');
      await client.start('typescript-language-server', ['--stdio']);

      expect(mockMessageConnection.trace).toHaveBeenCalledWith(
        'Verbose',
        expect.objectContaining({
          log: expect.any(Function),
        })
      );
    });

    it('should handle tracing errors gracefully', async () => {
      const { createLSPClient } = await import('../../../mtool/src/services/lsp/LSPClient.js');

      mockMessageConnection.trace.mockRejectedValue(new Error('Tracing not supported'));

      const client = createLSPClient('typescript');

      // Should not throw even if tracing fails
      await expect(client.start('typescript-language-server', ['--stdio'])).resolves.not.toThrow();
    });
  });
});
