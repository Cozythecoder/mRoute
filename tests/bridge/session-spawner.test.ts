/**
 * Session Spawner Tests
 * Comprehensive tests for session child process spawning
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSessionSpawner, safeFilenameId } from '@mroute/core';
import type { SessionSpawnerDeps, SessionSpawnOptions } from '@mroute/core';

// Mock child_process
const mockChildProcess = {
  pid: 12345,
  stdin: { write: vi.fn(), destroyed: false },
  stdout: { on: vi.fn(), pipe: vi.fn() },
  stderr: { on: vi.fn(), pipe: vi.fn() },
  on: vi.fn(),
  kill: vi.fn(),
  killed: false,
};

const createInterfaceMock = vi.fn();

vi.mock('child_process', () => ({
  spawn: vi.fn(() => mockChildProcess),
}));

vi.mock('readline', () => ({
  createInterface: createInterfaceMock,
}));

describe('createSessionSpawner', () => {
  let deps: SessionSpawnerDeps;
  let spawner: ReturnType<typeof createSessionSpawner>;

  beforeEach(() => {
    deps = {
      execPath: '/usr/bin/node',
      scriptArgs: ['/path/to/script.js'],
      env: { ...process.env, TEST_VAR: 'test' },
      verbose: false,
      sandbox: false,
      onDebug: vi.fn(),
    };

    spawner = createSessionSpawner(deps);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ===== BASIC SPAWN TESTS =====

  describe('Basic Spawning', () => {
    it('should spawn a session process', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'access-token-123',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      expect(handle).toBeDefined();
      expect(handle.sessionId).toBe('test-session-123');
      expect(handle.accessToken).toBe('access-token-123');
    });

    it('should use correct spawn arguments', () => {
      const { spawn } = require('child_process');
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'access-token-123',
      };

      spawner.spawn(opts, '/test/dir');

      expect(spawn).toHaveBeenCalledWith(
        '/usr/bin/node',
        expect.arrayContaining([
          '/path/to/script.js',
          '--print',
          '--sdk-url',
          'https://api.anthropic.com',
          '--session-id',
          'test-session-123',
          '--input-format',
          'stream-json',
          '--output-format',
          'stream-json',
          '--replay-user-messages',
        ]),
        expect.objectContaining({
          cwd: '/test/dir',
          stdio: ['pipe', 'pipe', 'pipe'],
          env: expect.any(Object),
        })
      );
    });

    it('should include verbose flag when enabled', () => {
      const verboseDeps: SessionSpawnerDeps = { ...deps, verbose: true };
      const verboseSpawner = createSessionSpawner(verboseDeps);
      const { spawn } = require('child_process');

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      verboseSpawner.spawn(opts, '/test/dir');

      const spawnArgs = spawn.mock.calls[0][1];
      expect(spawnArgs).toContain('--verbose');
    });

    it('should include debug file when specified', () => {
      const debugDeps: SessionSpawnerDeps = { ...deps, debugFile: '/tmp/debug.log' };
      const debugSpawner = createSessionSpawner(debugDeps);
      const { spawn } = require('child_process');

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      debugSpawner.spawn(opts, '/test/dir');

      const spawnArgs = spawn.mock.calls[0][1];
      expect(spawnArgs).toContain('--debug-file');
    });

    it('should include permission mode when specified', () => {
      const permDeps: SessionSpawnerDeps = { ...deps, permissionMode: 'interactive' };
      const permSpawner = createSessionSpawner(permDeps);
      const { spawn } = require('child_process');

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      permSpawner.spawn(opts, '/test/dir');

      const spawnArgs = spawn.mock.calls[0][1];
      expect(spawnArgs).toContain('--permission-mode');
      expect(spawnArgs).toContain('interactive');
    });
  });

  // ===== ENVIRONMENT VARIABLES TESTS =====

  describe('Environment Variables', () => {
    it('should set CLAUDE_CODE_ENVIRONMENT_KIND', () => {
      const { spawn } = require('child_process');
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      spawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_ENVIRONMENT_KIND).toBe('bridge');
    });

    it('should set CLAUDE_CODE_SESSION_ACCESS_TOKEN', () => {
      const { spawn } = require('child_process');
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'my-access-token',
      };

      spawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_SESSION_ACCESS_TOKEN).toBe('my-access-token');
    });

    it('should strip CLAUDE_CODE_OAUTH_TOKEN', () => {
      const oauthDeps: SessionSpawnerDeps = {
        ...deps,
        env: { ...deps.env, CLAUDE_CODE_OAUTH_TOKEN: 'should-be-removed' },
      };
      const oauthSpawner = createSessionSpawner(oauthDeps);
      const { spawn } = require('child_process');

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      oauthSpawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    });

    it('should set sandbox flag when enabled', () => {
      const sandboxDeps: SessionSpawnerDeps = { ...deps, sandbox: true };
      const sandboxSpawner = createSessionSpawner(sandboxDeps);
      const { spawn } = require('child_process');

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      sandboxSpawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_FORCE_SANDBOX).toBe('1');
    });

    it('should set CCR v2 environment variables', () => {
      const { spawn } = require('child_process');
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        useCcrV2: true,
        workerEpoch: 1234567890,
      };

      spawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_USE_CCR_V2).toBe('1');
      expect(spawnOptions.env.CLAUDE_CODE_WORKER_EPOCH).toBe('1234567890');
    });

    it('should set ingress v2 flag', () => {
      const { spawn } = require('child_process');
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      spawner.spawn(opts, '/test/dir');

      const spawnOptions = spawn.mock.calls[0][2];
      expect(spawnOptions.env.CLAUDE_CODE_POST_FOR_SESSION_INGRESS_V2).toBe('1');
    });
  });

  // ===== SESSION HANDLE TESTS =====

  describe('Session Handle', () => {
    it('should return handle with done promise', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      expect(handle.done).toBeInstanceOf(Promise);
    });

    it('should resolve done when process completes successfully', async () => {
      const { spawn } = require('child_process');
      let closeHandler: ((code: number | null, signal: string | null) => void) | null = null;

      // Set up close handler capture
      mockChildProcess.on.mockImplementation((event: string, handler: (code: number | null, signal: string | null) => void) => {
        if (event === 'close') {
          closeHandler = handler;
        }
      });

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      // Simulate successful completion
      if (closeHandler) {
        closeHandler(0, null);
      }

      const status = await handle.done;

      expect(status).toBe('completed');
    });

    it('should resolve done when process is interrupted', async () => {
      let closeHandler: ((code: number | null, signal: string | null) => void) | null = null;

      mockChildProcess.on.mockImplementation((event: string, handler: (code: number | null, signal: string | null) => void) => {
        if (event === 'close') {
          closeHandler = handler;
        }
      });

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      // Simulate interruption
      if (closeHandler) {
        closeHandler(null, 'SIGTERM');
      }

      const status = await handle.done;

      expect(status).toBe('interrupted');
    });

    it('should resolve done as failed when process errors', async () => {
      let closeHandler: ((code: number | null, signal: string | null) => void) | null = null;

      mockChildProcess.on.mockImplementation((event: string, handler: (code: number | null, signal: string | null) => void) => {
        if (event === 'close') {
          closeHandler = handler;
        }
      });

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      // Simulate failure
      if (closeHandler) {
        closeHandler(1, null);
      }

      const status = await handle.done;

      expect(status).toBe('failed');
    });

    it('should kill session gracefully', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.kill();

      expect(mockChildProcess.kill).toHaveBeenCalledWith('SIGTERM');
    });

    it('should force kill session', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.forceKill();

      expect(mockChildProcess.kill).toHaveBeenCalledWith('SIGKILL');
    });

    it('should not kill already killed process', () => {
      mockChildProcess.killed = true;
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.kill();

      // Should not try to kill again
      expect(mockChildProcess.kill).not.toHaveBeenCalled();
      mockChildProcess.killed = false;
    });

    it('should write to stdin', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.writeStdin('test data');

      expect(mockChildProcess.stdin.write).toHaveBeenCalledWith('test data');
    });

    it('should not write to destroyed stdin', () => {
      mockChildProcess.stdin.destroyed = true;
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.writeStdin('test data');

      expect(mockChildProcess.stdin.write).not.toHaveBeenCalled();
      mockChildProcess.stdin.destroyed = false;
    });

    it('should update access token', () => {
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'old-token',
      };

      const handle = spawner.spawn(opts, '/test/dir');
      handle.updateAccessToken('new-token');

      expect(handle.accessToken).toBe('new-token');
      expect(mockChildProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('CLAUDE_CODE_SESSION_ACCESS_TOKEN')
      );
    });
  });

  // ===== ACTIVITY TRACKING TESTS =====

  describe('Activity Tracking', () => {
    it('should track tool_start activities', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      // Simulate tool_use activity
      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'assistant',
          message: {
            content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/test.txt' } }],
          },
        }));
      }

      expect(handle.activities.length).toBeGreaterThan(0);
      expect(handle.currentActivity?.type).toBe('tool_start');
    });

    it('should track text activities', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'assistant',
          message: {
            content: [{ type: 'text', text: 'Hello world' }],
          },
        }));
      }

      const textActivities = handle.activities.filter(a => a.type === 'text');
      expect(textActivities.length).toBeGreaterThan(0);
    });

    it('should track result activities', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'result',
          subtype: 'success',
        }));
      }

      const resultActivities = handle.activities.filter(a => a.type === 'result');
      expect(resultActivities.length).toBeGreaterThan(0);
    });

    it('should track error activities', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'result',
          subtype: 'error',
          errors: ['Something went wrong'],
        }));
      }

      const errorActivities = handle.activities.filter(a => a.type === 'error');
      expect(errorActivities.length).toBeGreaterThan(0);
      expect(errorActivities[0]?.summary).toContain('Something went wrong');
    });

    it('should limit activities to last 10', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      const handle = spawner.spawn(opts, '/test/dir');

      // Add more than 10 activities
      if (lineHandler) {
        for (let i = 0; i < 15; i++) {
          lineHandler(JSON.stringify({
            type: 'assistant',
            message: {
              content: [{ type: 'text', text: `Message ${i}` }],
            },
          }));
        }
      }

      expect(handle.activities.length).toBeLessThanOrEqual(10);
    });

    it('should call onActivity callback', () => {
      const onActivity = vi.fn();
      const activityDeps: SessionSpawnerDeps = { ...deps, onActivity };
      const activitySpawner = createSessionSpawner(activityDeps);
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
      };

      activitySpawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'assistant',
          message: {
            content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/test.txt' } }],
          },
        }));
      }

      expect(onActivity).toHaveBeenCalledWith('test-session-123', expect.any(Object));
    });
  });

  // ===== FIRST USER MESSAGE TESTS =====

  describe('First User Message Detection', () => {
    it('should detect first user message', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const onFirstUserMessage = vi.fn();
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        onFirstUserMessage,
      };

      spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'user',
          message: {
            content: 'Hello, Claude!',
          },
        }));
      }

      expect(onFirstUserMessage).toHaveBeenCalledWith('Hello, Claude!');
    });

    it('should not trigger onFirstUserMessage for synthetic messages', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const onFirstUserMessage = vi.fn();
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        onFirstUserMessage,
      };

      spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'user',
          isSynthetic: true,
          message: {
            content: 'Synthetic message',
          },
        }));
      }

      expect(onFirstUserMessage).not.toHaveBeenCalled();
    });

    it('should not trigger onFirstUserMessage for tool responses', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const onFirstUserMessage = vi.fn();
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        onFirstUserMessage,
      };

      spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'user',
          parent_tool_use_id: 'tool-123',
          message: {
            content: 'Tool result',
          },
        }));
      }

      expect(onFirstUserMessage).not.toHaveBeenCalled();
    });

    it('should only trigger once for first message', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const onFirstUserMessage = vi.fn();
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        onFirstUserMessage,
      };

      spawner.spawn(opts, '/test/dir');

      // First message
      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'user',
          message: { content: 'First message' },
        }));

        // Second message
        lineHandler(JSON.stringify({
          type: 'user',
          message: { content: 'Second message' },
        }));
      }

      expect(onFirstUserMessage).toHaveBeenCalledTimes(1);
      expect(onFirstUserMessage).toHaveBeenCalledWith('First message');
    });

    it('should extract text from content array', () => {
      let lineHandler: ((line: string) => void) | null = null;

      createInterfaceMock.mockImplementation(() => ({
        on: (event: string, handler: (line: string) => void) => {
          if (event === 'line') {
            lineHandler = handler;
          }
        },
      }));

      const onFirstUserMessage = vi.fn();
      const opts: SessionSpawnOptions = {
        sessionId: 'test-session-123',
        sdkUrl: 'https://api.anthropic.com',
        accessToken: 'token',
        onFirstUserMessage,
      };

      spawner.spawn(opts, '/test/dir');

      if (lineHandler) {
        lineHandler(JSON.stringify({
          type: 'user',
          message: {
            content: [
              { type: 'text', text: 'Hello from array' },
            ],
          },
        }));
      }

      expect(onFirstUserMessage).toHaveBeenCalledWith('Hello from array');
    });
  });

  // ===== UTILITY FUNCTIONS TESTS =====

  describe('safeFilenameId', () => {
    it('should return safe filename for valid ID', () => {
      expect(safeFilenameId('test-id-123')).toBe('test-id-123');
    });

    it('should replace unsafe characters', () => {
      expect(safeFilenameId('test/id:with|unsafe<>chars')).toBe('test_id_with_unsafe__chars');
    });

    it('should handle session IDs with special characters', () => {
      expect(safeFilenameId('session:abc/123')).toBe('session_abc_123');
    });
  });
});
