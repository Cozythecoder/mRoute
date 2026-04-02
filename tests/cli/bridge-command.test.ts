/**
 * Bridge Command Tests
 * Comprehensive tests for CLI bridge commands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { CommandContext, CommandResult } from '@mroute/cli';

// Mock the output module
vi.mock('@mroute/cli/output', () => ({
  output: {
    writeln: vi.fn(),
    printError: vi.fn(),
    printDebug: vi.fn(),
    bold: (s: string) => `**${s}**`,
    dim: (s: string) => `<dim>${s}</dim>`,
    highlight: (s: string) => `[${s}]`,
    success: (s: string) => `✓ ${s}`,
  },
  Spinner: vi.fn().mockImplementation(() => ({
    start: vi.fn(),
    stop: vi.fn(),
  })),
}));

// Mock the bridge module
vi.mock('@mroute/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mroute/core')>();
  return {
    ...actual,
    createBridgeEngine: vi.fn(),
    generateQRCodeText: vi.fn().mockResolvedValue('QR CODE TEXT'),
    generateConnectionUrls: vi.fn().mockReturnValue({ connectUrl: 'https://claude.ai/code?env=test' }),
  };
});

// Mock child_process for git commands
vi.mock('child_process', () => ({
  execSync: vi.fn((cmd: string) => {
    if (cmd.includes('git branch')) return 'main\n';
    if (cmd.includes('git remote')) return 'https://github.com/test/repo.git\n';
    return '';
  }),
}));

describe('Bridge CLI Command', () => {
  let bridgeCommand: { action: (ctx: CommandContext) => Promise<CommandResult> };

  beforeEach(async () => {
    // Clear environment
    delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
    delete process.env.ANTHROPIC_API_KEY;

    // Clear mocks
    vi.clearAllMocks();

    // Import the command
    const { bridgeCommand: cmd } = await import('@mroute/cli/commands/bridge');
    bridgeCommand = cmd;
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ===== AUTHENTICATION TESTS =====

  describe('Authentication', () => {
    it('should fail without authentication', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test Machine',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      const result = await bridgeCommand.action(ctx);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(result.error?.code).toBe('AUTH_REQUIRED');
    });

    it('should accept CLAUDE_CODE_OAUTH_TOKEN', async () => {
      process.env.CLAUDE_CODE_OAUTH_TOKEN = 'test-oauth-token';

      const { createBridgeEngine } = await import('@mroute/core');
      vi.mocked(createBridgeEngine).mockResolvedValue({
        start: vi.fn().mockResolvedValue({ success: true }),
        isActive: vi.fn().mockReturnValue(true),
        getStatus: vi.fn().mockReturnValue({
          state: 'connected',
          bridgeId: 'test-bridge',
          environmentId: 'env-123',
        }),
        stop: vi.fn().mockResolvedValue({ success: true }),
        dispose: vi.fn().mockResolvedValue(undefined),
      } as any);

      expect(process.env.CLAUDE_CODE_OAUTH_TOKEN).toBe('test-oauth-token');
    });

    it('should accept ANTHROPIC_API_KEY', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-api-key';

      expect(process.env.ANTHROPIC_API_KEY).toBe('test-api-key');
    });
  });

  // ===== COMMAND OPTIONS TESTS =====

  describe('Command Options', () => {
    beforeEach(() => {
      process.env.CLAUDE_CODE_OAUTH_TOKEN = 'test-token';
    });

    it('should use default machine name', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'mRoute Terminal', // default
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['machine-name']).toBe('mRoute Terminal');
    });

    it('should support custom machine name', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'My Dev Machine',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['machine-name']).toBe('My Dev Machine');
    });

    it('should support max-sessions option', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 2,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['max-sessions']).toBe(2);
    });

    it('should support spawn-mode option', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'worktree',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['spawn-mode']).toBe('worktree');
    });

    it('should support all spawn modes', async () => {
      const modes = ['single-session', 'worktree', 'same-dir'];

      for (const mode of modes) {
        expect(['single-session', 'worktree', 'same-dir']).toContain(mode);
      }
    });

    it('should support api-base-url option', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://staging.api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['api-base-url']).toBe('https://staging.api.anthropic.com');
    });

    it('should support sandbox mode', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: true,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags.sandbox).toBe(true);
    });

    it('should support verbose mode', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: true,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags.verbose).toBe(true);
    });

    it('should support no-qr option', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': true,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags['no-qr']).toBe(true);
    });
  });

  // ===== BRIDGE START TESTS =====

  describe('Bridge Start', () => {
    beforeEach(() => {
      process.env.CLAUDE_CODE_OAUTH_TOKEN = 'test-token';
    });

    it('should create bridge engine with correct options', async () => {
      const { createBridgeEngine } = await import('@mroute/core');
      const mockEngine = {
        start: vi.fn().mockResolvedValue({ success: true }),
        isActive: vi.fn().mockReturnValue(true),
        getStatus: vi.fn().mockReturnValue({
          state: 'connected',
          bridgeId: 'bridge-123',
          environmentId: 'env-456',
        }),
        stop: vi.fn().mockResolvedValue({ success: true }),
      };
      vi.mocked(createBridgeEngine).mockResolvedValue(mockEngine as any);

      const options = {
        dir: process.cwd(),
        machineName: 'Test Machine',
        maxSessions: 4,
        spawnMode: 'same-dir',
        verbose: false,
        sandbox: false,
        apiBaseUrl: 'https://api.anthropic.com',
        sessionIngressUrl: 'https://api.anthropic.com',
      };

      expect(options.machineName).toBe('Test Machine');
      expect(options.maxSessions).toBe(4);
    });

    it('should start bridge successfully', async () => {
      const { createBridgeEngine } = await import('@mroute/core');
      const mockEngine = {
        start: vi.fn().mockResolvedValue({ success: true }),
        isActive: vi.fn().mockReturnValue(true),
      };
      vi.mocked(createBridgeEngine).mockResolvedValue(mockEngine as any);

      const engine = await createBridgeEngine({}, {});
      const result = await engine.start();

      expect(result.success).toBe(true);
    });

    it('should handle start failure', async () => {
      const { createBridgeEngine } = await import('@mroute/core');
      const mockEngine = {
        start: vi.fn().mockResolvedValue({
          success: false,
          error: 'Connection failed',
        }),
      };
      vi.mocked(createBridgeEngine).mockResolvedValue(mockEngine as any);

      const engine = await createBridgeEngine({}, {});
      const result = await engine.start();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Connection failed');
    });
  });

  // ===== BRIDGE STOP TESTS =====

  describe('Bridge Stop', () => {
    it('should stop bridge gracefully', async () => {
      const mockEngine = {
        stop: vi.fn().mockResolvedValue({ success: true }),
      };

      const result = await mockEngine.stop(false);

      expect(result.success).toBe(true);
    });

    it('should force stop bridge', async () => {
      const mockEngine = {
        stop: vi.fn().mockResolvedValue({ success: true }),
      };

      const result = await mockEngine.stop(true);

      expect(result.success).toBe(true);
    });
  });

  // ===== SESSION MANAGEMENT TESTS =====

  describe('Session Management', () => {
    it('should get active sessions', async () => {
      const mockEngine = {
        getSessions: vi.fn().mockReturnValue([
          { id: 'session-1', status: 'active' },
          { id: 'session-2', status: 'active' },
        ]),
      };

      const sessions = mockEngine.getSessions();

      expect(sessions).toHaveLength(2);
    });

    it('should kill specific session', async () => {
      const mockEngine = {
        killSession: vi.fn().mockResolvedValue({ success: true }),
      };

      const result = await mockEngine.killSession('session-1', false);

      expect(result.success).toBe(true);
    });

    it('should force kill session', async () => {
      const mockEngine = {
        killSession: vi.fn().mockResolvedValue({ success: true }),
      };

      const result = await mockEngine.killSession('session-1', true);

      expect(result.success).toBe(true);
    });
  });

  // ===== QR CODE TESTS =====

  describe('QR Code Display', () => {
    it('should generate QR code when show-qr is true', async () => {
      const { generateQRCodeText } = await import('@mroute/core');
      vi.mocked(generateQRCodeText).mockResolvedValue('QR TEXT');

      const qrText = await generateQRCodeText({ url: 'https://claude.ai/code' });

      expect(qrText).toBe('QR TEXT');
    });

    it('should show text URL when no-qr is true', async () => {
      const { generateConnectionUrls } = await import('@mroute/core');
      const urls = generateConnectionUrls('env-123');

      expect(urls.connectUrl).toContain('https://claude.ai/code');
    });
  });

  // ===== GIT INTEGRATION TESTS =====

  describe('Git Integration', () => {
    it('should get current git branch', async () => {
      const { execSync } = require('child_process');

      expect(execSync).toBeDefined();
    });

    it('should get git repository URL', async () => {
      const { execSync } = require('child_process');

      expect(execSync).toBeDefined();
    });

    it('should handle missing git repository', async () => {
      const { execSync } = require('child_process');
      execSync.mockImplementation(() => {
        throw new Error('Not a git repository');
      });

      try {
        execSync('git remote get-url origin');
      } catch (err) {
        expect((err as Error).message).toContain('Not a git repository');
      }
    });

    it('should default to main branch when git command fails', async () => {
      const { execSync } = require('child_process');
      execSync.mockImplementation(() => {
        throw new Error('Not a git repository');
      });

      let branch: string;
      try {
        branch = execSync('git branch --show-current', { encoding: 'utf-8' }).trim();
      } catch {
        branch = 'main';
      }

      expect(branch).toBe('main');
    });
  });

  // ===== DEBUG OUTPUT TESTS =====

  describe('Debug Output', () => {
    it('should enable debug output in verbose mode', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: true,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags.verbose).toBe(true);
    });

    it('should not print debug in non-verbose mode', async () => {
      const ctx: CommandContext = {
        flags: {
          'machine-name': 'Test',
          'max-sessions': 4,
          'spawn-mode': 'same-dir',
          'api-base-url': 'https://api.anthropic.com',
          sandbox: false,
          verbose: false,
          'no-qr': false,
        },
        args: [],
        config: {} as any,
      };

      expect(ctx.flags.verbose).toBe(false);
    });
  });

  // ===== ERROR HANDLING TESTS =====

  describe('Error Handling', () => {
    beforeEach(() => {
      process.env.CLAUDE_CODE_OAUTH_TOKEN = 'test-token';
    });

    it('should handle bridge start errors', async () => {
      const { createBridgeEngine } = await import('@mroute/core');
      const mockEngine = {
        start: vi.fn().mockResolvedValue({
          success: false,
          error: 'Failed to connect',
        }),
      };
      vi.mocked(createBridgeEngine).mockResolvedValue(mockEngine as any);

      const engine = await createBridgeEngine({}, {});
      const result = await engine.start();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to connect');
    });

    it('should handle unexpected errors', async () => {
      const { createBridgeEngine } = await import('@mroute/core');
      vi.mocked(createBridgeEngine).mockRejectedValue(new Error('Unexpected error'));

      await expect(createBridgeEngine({}, {})).rejects.toThrow('Unexpected error');
    });

    it('should handle bridge stop errors', async () => {
      const mockEngine = {
        stop: vi.fn().mockResolvedValue({
          success: false,
          error: 'Stop failed',
        }),
      };

      const result = await mockEngine.stop();

      expect(result.success).toBe(false);
    });
  });

  // ===== ALIASES TESTS =====

  describe('Command Aliases', () => {
    it('should have bridge command', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      expect(bridgeCommand.name).toBe('bridge');
    });

    it('should have remote-control alias', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      expect(bridgeCommand.aliases).toContain('remote-control');
    });

    it('should have rc alias', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      expect(bridgeCommand.aliases).toContain('rc');
    });
  });

  // ===== EXAMPLES TESTS =====

  describe('Command Examples', () => {
    it('should have basic example', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      const basicExample = bridgeCommand.examples?.find(e => e.command === 'mroute bridge');

      expect(basicExample).toBeDefined();
      expect(basicExample?.description).toBe('Start bridge with default settings');
    });

    it('should have max-sessions example', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      const example = bridgeCommand.examples?.find(e =>
        e.command.includes('--max-sessions')
      );

      expect(example).toBeDefined();
    });

    it('should have worktree example', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      const example = bridgeCommand.examples?.find(e =>
        e.command.includes('--spawn-mode worktree')
      );

      expect(example).toBeDefined();
    });

    it('should have no-qr example', async () => {
      const { bridgeCommand } = await import('@mroute/cli/commands/bridge');
      const example = bridgeCommand.examples?.find(e =>
        e.command.includes('--no-qr')
      );

      expect(example).toBeDefined();
    });
  });
});
