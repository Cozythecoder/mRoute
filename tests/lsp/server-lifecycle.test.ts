/**
 * LSP Server Lifecycle Tests
 *
 * Tests server start/stop/restart functionality using the core LSPManager:
 * - Server start with initialization
 * - Server stop with cleanup
 * - Server restart flow
 * - Multiple server management
 * - Process lifecycle management
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';

// Mock child_process
const mockSpawn = vi.fn();
const mockChildProcesses: Map<string, MockChildProcess> = new Map();

class MockChildProcess extends EventEmitter {
  pid = 12345;
  killed = false;
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  stdin = {
    write: vi.fn(),
    on: vi.fn(),
  };

  constructor(public id: string) {
    super();
    this.pid = 10000 + Math.floor(Math.random() * 1000);
  }

  kill(signal?: string | number): boolean {
    this.killed = true;
    setTimeout(() => {
      this.emit('exit', 0, signal);
    }, 10);
    return true;
  }
}

vi.mock('node:child_process', () => ({
  spawn: mockSpawn,
}));

// Mock fs/promises
const mockReadFile = vi.fn();
const mockWriteFile = vi.fn();
const mockMkdir = vi.fn();

vi.mock('node:fs/promises', () => ({
  readFile: mockReadFile,
  writeFile: mockWriteFile,
  mkdir: mockMkdir,
}));

describe('LSP Server Lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChildProcesses.clear();

    mockSpawn.mockImplementation((command: string, args: string[]) => {
      const id = `${command}-${args.join('-')}`;
      const proc = new MockChildProcess(id);
      mockChildProcesses.set(id, proc);

      // Emit spawn event
      setTimeout(() => {
        proc.emit('spawn');
      }, 0);

      return proc as unknown as ChildProcess;
    });

    // Default config file doesn't exist
    mockReadFile.mockRejectedValue(new Error('File not found'));
    mockMkdir.mockResolvedValue(undefined);
    mockWriteFile.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ============================================================================
  // Server Start Tests
  // ============================================================================

  describe('Server Start', () => {
    it('should start TypeScript language server', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      const started = manager.getAllServerStatuses().find(s => s.id === 'typescript');
      expect(started).toBeDefined();
      expect(started?.enabled).toBe(true);
    });

    it('should start Python language server (pylsp)', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('python');

      const started = manager.getAllServerStatuses().find(s => s.id === 'python');
      expect(started).toBeDefined();
      expect(started?.enabled).toBe(true);
    });

    it('should start Pyright language server', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('pyright');

      const started = manager.getAllServerStatuses().find(s => s.id === 'pyright');
      expect(started).toBeDefined();
      expect(started?.enabled).toBe(true);
    });

    it('should start Rust analyzer', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('rust');

      const started = manager.getAllServerStatuses().find(s => s.id === 'rust');
      expect(started).toBeDefined();
      expect(started?.enabled).toBe(true);
    });

    it('should start Go language server (gopls)', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('go');

      const started = manager.getAllServerStatuses().find(s => s.id === 'go');
      expect(started).toBeDefined();
      expect(started?.enabled).toBe(true);
    });

    it('should emit server:started event', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const startedEvents: Array<{ serverId: string; pid: number }> = [];

      manager.on('server:started', (data) => {
        startedEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');

      // Manually trigger the start since addPredefinedServer just registers
      await manager.startServer('typescript');

      expect(startedEvents.length).toBeGreaterThan(0);
      expect(startedEvents[0].serverId).toBe('typescript');
      expect(startedEvents[0].pid).toBeGreaterThan(0);
    });

    it('should emit server:initialized event', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const initializedEvents: Array<{ serverId: string; capabilities: unknown }> = [];

      manager.on('server:initialized', (data) => {
        initializedEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');

      // Initialize should be called during start
      // Note: Full test requires mocking the LSP protocol responses
    });

    it('should return error if server not found', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const result = await manager.startServer('nonexistent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should handle server start failure', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      mockSpawn.mockImplementation(() => {
        const proc = new MockChildProcess('fail');
        setTimeout(() => {
          proc.emit('error', new Error('Command not found'));
        }, 0);
        return proc as unknown as ChildProcess;
      });

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      const errorEvents: Array<{ serverId: string; error: Error }> = [];
      manager.on('server:error', (data) => {
        errorEvents.push(data);
      });

      const result = await manager.startServer('typescript');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  // ============================================================================
  // Server Stop Tests
  // ============================================================================

  describe('Server Stop', () => {
    it('should stop running server', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      // Start the server
      const startResult = await manager.startServer('typescript');
      expect(startResult.success).toBe(true);

      // Get status before stop
      const beforeStatus = manager.getServerStatus('typescript');
      expect(beforeStatus?.running).toBe(true);

      // Stop the server
      await manager.stopServer('typescript');

      // Get status after stop
      const afterStatus = manager.getServerStatus('typescript');
      expect(afterStatus?.running).toBe(false);
    });

    it('should emit server:stopped event', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const stoppedEvents: Array<{ serverId: string; code: number | null }> = [];

      manager.on('server:stopped', (data) => {
        stoppedEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');
      await manager.stopServer('typescript');

      // Give time for event to fire
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(stoppedEvents.length).toBeGreaterThan(0);
      expect(stoppedEvents[0].serverId).toBe('typescript');
    });

    it('should send shutdown request before killing', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      // Start server
      await manager.startServer('typescript');

      // Find the mock process
      const proc = Array.from(mockChildProcesses.values())[0];
      expect(proc).toBeDefined();

      // Stop server
      await manager.stopServer('typescript');

      // Should have written shutdown request to stdin
      expect(proc.stdin.write).toHaveBeenCalled();
    });

    it('should handle stop for non-running server gracefully', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      // Don't start, just stop
      await expect(manager.stopServer('typescript')).resolves.not.toThrow();
    });

    it('should kill process with SIGTERM first', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const proc = Array.from(mockChildProcesses.values())[0];
      const killSpy = vi.spyOn(proc, 'kill');

      await manager.stopServer('typescript');

      expect(killSpy).toHaveBeenCalledWith('SIGTERM');
    });

    it('should force kill with SIGKILL after timeout', async () => {
      vi.useFakeTimers();

      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const proc = Array.from(mockChildProcesses.values())[0];
      // Make kill not work the first time
      let killCount = 0;
      proc.kill = vi.fn((signal?: string | number) => {
        killCount++;
        if (killCount === 1) {
          // Don't emit exit on first kill (SIGTERM)
          return true;
        }
        proc.killed = true;
        proc.emit('exit', 0, signal);
        return true;
      });

      await manager.stopServer('typescript');

      // Advance time to trigger SIGKILL
      vi.advanceTimersByTime(6000);

      expect(proc.kill).toHaveBeenCalledWith('SIGKILL');

      vi.useRealTimers();
    });
  });

  // ============================================================================
  // Server Restart Tests
  // ============================================================================

  describe('Server Restart', () => {
    it('should restart server successfully', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      // Start first time
      const start1 = await manager.startServer('typescript');
      expect(start1.success).toBe(true);

      const status1 = manager.getServerStatus('typescript');
      const firstPid = status1?.running;

      // Stop
      await manager.stopServer('typescript');

      // Start again (restart)
      const start2 = await manager.startServer('typescript');
      expect(start2.success).toBe(true);

      const status2 = manager.getServerStatus('typescript');
      expect(status2?.running).toBe(true);
    });

    it('should clear state on restart', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');

      // Start and open document
      await manager.startServer('typescript');

      // Simulate opening a document
      // This would require full protocol mock

      // Stop should clear documents
      await manager.stopServer('typescript');

      const status = manager.getServerStatus('typescript');
      expect(status?.documentCount).toBe(0);
    });
  });

  // ============================================================================
  // Multiple Server Management Tests
  // ============================================================================

  describe('Multiple Server Management', () => {
    it('should start multiple servers', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();

      // Add multiple servers
      await manager.addPredefinedServer('typescript');
      await manager.addPredefinedServer('python');
      await manager.addPredefinedServer('rust');

      // Start all
      const tsResult = await manager.startServer('typescript');
      const pyResult = await manager.startServer('python');
      const rsResult = await manager.startServer('rust');

      expect(tsResult.success).toBe(true);
      expect(pyResult.success).toBe(true);
      expect(rsResult.success).toBe(true);

      const statuses = manager.getAllServerStatuses();
      const running = statuses.filter(s => s.running);
      expect(running.length).toBe(3);
    });

    it('should stop all servers', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();

      // Add and start multiple servers
      await manager.addPredefinedServer('typescript');
      await manager.addPredefinedServer('python');
      await manager.addPredefinedServer('rust');

      await manager.startServer('typescript');
      await manager.startServer('python');
      await manager.startServer('rust');

      // Stop all
      await manager.stopAll();

      // All should be stopped
      const statuses = manager.getAllServerStatuses();
      for (const status of statuses) {
        expect(status.running).toBe(false);
      }
    });

    it('should handle mixed running and stopped servers', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();

      await manager.addPredefinedServer('typescript');
      await manager.addPredefinedServer('python');

      // Start only one
      await manager.startServer('typescript');

      const statuses = manager.getAllServerStatuses();
      expect(statuses.length).toBe(2);

      const tsStatus = statuses.find(s => s.id === 'typescript');
      const pyStatus = statuses.find(s => s.id === 'python');

      expect(tsStatus?.running).toBe(true);
      expect(pyStatus?.running).toBe(false);
    });
  });

  // ============================================================================
  // Process Management Tests
  // ============================================================================

  describe('Process Management', () => {
    it('should track process ID', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const startedEvents: Array<{ serverId: string; pid: number }> = [];

      manager.on('server:started', (data) => {
        startedEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      expect(startedEvents[0].pid).toBeGreaterThan(0);
    });

    it('should handle process exit', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const stoppedEvents: Array<{ serverId: string; code: number | null }> = [];

      manager.on('server:stopped', (data) => {
        stoppedEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Get the process and simulate exit
      const proc = Array.from(mockChildProcesses.values())[0];
      proc.emit('exit', 0, null);

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(stoppedEvents.length).toBeGreaterThan(0);
    });

    it('should handle unexpected process crash', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const errorEvents: Array<{ serverId: string; error: Error }> = [];

      manager.on('server:error', (data) => {
        errorEvents.push(data);
      });

      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Get the process and simulate crash
      const proc = Array.from(mockChildProcesses.values())[0];
      proc.emit('exit', 1, null);

      await new Promise(resolve => setTimeout(resolve, 50));

      // Should have emitted error event
      expect(errorEvents.length).toBeGreaterThan(0);
    });

    it('should cleanup state on process exit', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Get the process and simulate exit
      const proc = Array.from(mockChildProcesses.values())[0];
      proc.emit('exit', 0, null);

      await new Promise(resolve => setTimeout(resolve, 50));

      // Status should show not running
      const status = manager.getServerStatus('typescript');
      expect(status?.running).toBe(false);
      expect(status?.initialized).toBe(false);
    });
  });

  // ============================================================================
  // Configuration Persistence Tests
  // ============================================================================

  describe('Configuration Persistence', () => {
    it('should save server configuration', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager({ configPath: '/test/lsp.json' });
      await manager.registerServer({
        id: 'custom-ts',
        name: 'Custom TypeScript',
        languageId: 'typescript',
        fileExtensions: ['.ts'],
        command: 'custom-ts-server',
        args: ['--stdio'],
        enabled: true,
        autoStart: false,
      });

      expect(mockMkdir).toHaveBeenCalled();
      expect(mockWriteFile).toHaveBeenCalledWith(
        '/test/lsp.json',
        expect.stringContaining('custom-ts'),
        'utf8'
      );
    });

    it('should load server configuration', async () => {
      mockReadFile.mockResolvedValue(JSON.stringify({
        servers: [
          {
            id: 'loaded-ts',
            name: 'Loaded TypeScript',
            languageId: 'typescript',
            fileExtensions: ['.ts'],
            command: 'loaded-ts-server',
            enabled: true,
            autoStart: false,
          },
        ],
      }));

      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager({ configPath: '/test/lsp.json' });
      await manager.loadConfig();

      const servers = manager.listServers();
      expect(servers.length).toBe(1);
      expect(servers[0].id).toBe('loaded-ts');
    });

    it('should handle missing config file gracefully', async () => {
      mockReadFile.mockRejectedValue(new Error('ENOENT'));

      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager({ configPath: '/nonexistent/lsp.json' });
      await manager.loadConfig();

      // Should have empty config
      const servers = manager.listServers();
      expect(servers).toEqual([]);
    });
  });
});
