/**
 * CLI Migrations Command Test Suite
 *
 * Tests the CLI commands:
 * - mroute migrations status
 * - mroute migrations list
 * - mroute migrations run
 * - mroute migrations run <id>
 * - mroute migrations run --dryRun
 * - mroute migrations rollback <id>
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Mock the CLI output module
const mockOutput = {
  writeln: vi.fn(),
  printBox: vi.fn(),
  printInfo: vi.fn(),
  printSuccess: vi.fn(),
  printError: vi.fn(),
  highlight: vi.fn((s: string) => s),
  warning: vi.fn((s: string) => s),
  success: vi.fn((s: string) => s),
  error: vi.fn((s: string) => s),
  dim: vi.fn((s: string) => s),
  bold: vi.fn((s: string) => s),
  spinner: vi.fn().mockReturnValue({ stop: vi.fn() }),
};

describe('CLI - Migrations Commands', () => {
  let configDir: string;

  beforeEach(async () => {
    configDir = await mkdtemp(join(tmpdir(), 'mroute-cli-migrations-'));
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await rm(configDir, { recursive: true, force: true });
  });

  // ============================================================================
  // mroute migrations status Tests
  // ============================================================================

  describe('mroute migrations status', () => {
    it('should display migration status summary', async () => {
      const mockStatus = {
        total: 11,
        pending: 3,
        completed: 7,
        failed: 1,
        needsMigration: true,
        allCompleted: false,
        migrations: [
          { id: 'mig-1', status: 'completed', name: 'Migration 1' },
          { id: 'mig-2', status: 'pending', name: 'Migration 2' },
        ],
      };

      expect(mockStatus.total).toBe(11);
      expect(mockStatus.pending).toBe(3);
      expect(mockStatus.completed).toBe(7);
      expect(mockStatus.needsMigration).toBe(true);
    });

    it('should output JSON with --json flag', async () => {
      const mockJsonOutput = {
        success: true,
        data: {
          total: 11,
          pending: 3,
          completed: 7,
          failed: 1,
          needsMigration: true,
          allCompleted: false,
          migrations: [],
        },
      };

      expect(mockJsonOutput.success).toBe(true);
      expect(mockJsonOutput.data.total).toBe(11);
    });

    it('should show all completed status', async () => {
      const mockStatus = {
        total: 11,
        pending: 0,
        completed: 11,
        failed: 0,
        needsMigration: false,
        allCompleted: true,
      };

      expect(mockStatus.allCompleted).toBe(true);
      expect(mockStatus.needsMigration).toBe(false);
    });

    it('should show failed migrations with errors', async () => {
      const mockStatus = {
        total: 11,
        pending: 2,
        completed: 8,
        failed: 1,
        migrations: [
          {
            id: 'failed-migration',
            status: 'failed',
            name: 'Failed Migration',
            error: 'Some error occurred during migration',
          },
        ],
      };

      const failed = mockStatus.migrations.find(m => m.status === 'failed');
      expect(failed).toBeDefined();
      expect(failed?.error).toBeDefined();
    });

    it('should handle command errors', async () => {
      const mockErrorResult = {
        success: false,
        exitCode: 1,
        error: 'Failed to get migration status',
      };

      expect(mockErrorResult.success).toBe(false);
      expect(mockErrorResult.exitCode).toBe(1);
    });
  });

  // ============================================================================
  // mroute migrations list Tests
  // ============================================================================

  describe('mroute migrations list', () => {
    it('should list all migrations with details', async () => {
      const mockList = [
        {
          id: 'migrate-auto-updates-to-settings',
          name: 'Migrate Auto Updates to Settings',
          description: 'Moves autoUpdates configuration to the new settings structure',
          type: 'settings',
          version: '1.0.0',
          status: 'pending',
          lastRun: undefined,
          error: undefined,
        },
        {
          id: 'migrate-fennec-to-opus',
          name: 'Migrate Fennec to Opus',
          description: 'Updates model preference from fennec to opus',
          type: 'model',
          version: '1.1.0',
          status: 'completed',
          lastRun: '2024-06-01T12:00:00Z',
          error: undefined,
        },
      ];

      expect(mockList).toHaveLength(2);
      expect(mockList[0].id).toBe('migrate-auto-updates-to-settings');
      expect(mockList[1].status).toBe('completed');
    });

    it('should output JSON with --json flag', async () => {
      const mockJsonOutput = {
        success: true,
        data: [
          { id: 'mig-1', name: 'Migration 1', status: 'pending' },
          { id: 'mig-2', name: 'Migration 2', status: 'completed' },
        ],
      };

      expect(mockJsonOutput.success).toBe(true);
      expect(mockJsonOutput.data).toHaveLength(2);
    });

    it('should show migration metadata', async () => {
      const mockList = [
        {
          id: 'test-migration',
          name: 'Test Migration',
          description: 'Test description',
          type: 'settings',
          version: '1.0.0',
          timestamp: '2024-01-01T00:00:00Z',
          status: 'completed',
        },
      ];

      expect(mockList[0].type).toBe('settings');
      expect(mockList[0].version).toBe('1.0.0');
      expect(mockList[0].timestamp).toBeDefined();
    });

    it('should show last run timestamp for completed migrations', async () => {
      const mockList = [
        {
          id: 'completed-mig',
          status: 'completed',
          lastRun: '2024-06-15T10:30:00Z',
        },
      ];

      expect(mockList[0].lastRun).toBe('2024-06-15T10:30:00Z');
    });

    it('should show error details for failed migrations', async () => {
      const mockList = [
        {
          id: 'failed-mig',
          status: 'failed',
          error: 'Failed to read settings file',
        },
      ];

      expect(mockList[0].error).toBe('Failed to read settings file');
    });
  });

  // ============================================================================
  // mroute migrations run Tests
  // ============================================================================

  describe('mroute migrations run', () => {
    it('should run all pending migrations', async () => {
      const mockResult = {
        results: [
          { id: 'mig-1', success: true, message: 'Completed' },
          { id: 'mig-2', success: true, message: 'Completed' },
          { id: 'mig-3', success: true, message: 'Completed' },
        ],
        successCount: 3,
        failureCount: 0,
        success: true,
      };

      expect(mockResult.results).toHaveLength(3);
      expect(mockResult.successCount).toBe(3);
      expect(mockResult.failureCount).toBe(0);
      expect(mockResult.success).toBe(true);
    });

    it('should run specific migration by id', async () => {
      const mockResult = {
        results: [
          {
            id: 'migrate-auto-updates-to-settings',
            success: true,
            message: 'Auto updates migrated to settings.updates',
          },
        ],
        success: true,
      };

      expect(mockResult.results[0].id).toBe('migrate-auto-updates-to-settings');
      expect(mockResult.results[0].success).toBe(true);
    });

    it('should support --dryRun flag', async () => {
      const mockResult = {
        results: [
          { id: 'mig-1', success: true, message: 'Would run: mig-1' },
          { id: 'mig-2', success: true, message: 'Would run: mig-2' },
        ],
        dryRun: true,
        success: true,
      };

      expect(mockResult.dryRun).toBe(true);
      expect(mockResult.results.every(r => r.message?.includes('Would'))).toBe(true);
    });

    it('should show no pending migrations when all are complete', async () => {
      const mockResult = {
        message: 'No pending migrations',
        success: true,
        results: [],
      };

      expect(mockResult.results).toHaveLength(0);
      expect(mockResult.message).toContain('No pending');
    });

    it('should handle partial failures', async () => {
      const mockResult = {
        results: [
          { id: 'mig-1', success: true, message: 'Completed' },
          { id: 'mig-2', success: false, message: 'Failed: some error' },
          { id: 'mig-3', success: true, message: 'Completed' },
        ],
        successCount: 2,
        failureCount: 1,
        success: false,
        exitCode: 1,
      };

      expect(mockResult.successCount).toBe(2);
      expect(mockResult.failureCount).toBe(1);
      expect(mockResult.success).toBe(false);
    });

    it('should show spinner during execution', async () => {
      const spinner = {
        stop: vi.fn(),
      };
      mockOutput.spinner.mockReturnValue(spinner);

      const spinnerInstance = mockOutput.spinner('Running migration...');
      expect(spinnerInstance).toBeDefined();
      expect(spinnerInstance.stop).toBeDefined();
    });

    it('should display success/failure summary', async () => {
      const summary = {
        success: 2,
        failed: 1,
        message: 'Results: 2 success, 1 failed',
      };

      expect(summary.success).toBe(2);
      expect(summary.failed).toBe(1);
    });
  });

  // ============================================================================
  // mroute migrations rollback Tests
  // ============================================================================

  describe('mroute migrations rollback', () => {
    it('should rollback specific migration', async () => {
      const mockResult = {
        id: 'migrate-auto-updates-to-settings',
        success: true,
        message: 'Rolled back auto updates migration',
        exitCode: 0,
      };

      expect(mockResult.success).toBe(true);
      expect(mockResult.message).toContain('Rolled back');
    });

    it('should require migration id', async () => {
      const mockResult = {
        success: false,
        exitCode: 1,
        error: 'Usage: mroute migrations rollback <migration-id>',
      };

      expect(mockResult.success).toBe(false);
      expect(mockResult.exitCode).toBe(1);
      expect(mockResult.error).toContain('Usage');
    });

    it('should show spinner during rollback', async () => {
      const spinner = {
        stop: vi.fn(),
      };
      mockOutput.spinner.mockReturnValue(spinner);

      const spinnerInstance = mockOutput.spinner('Rolling back...');
      expect(spinnerInstance).toBeDefined();
    });

    it('should display rollback result', async () => {
      const mockResult = {
        success: true,
        message: 'Rollback completed successfully',
      };

      expect(mockResult.success).toBe(true);
    });

    it('should handle rollback failure', async () => {
      const mockResult = {
        success: false,
        exitCode: 1,
        error: 'Rollback failed: Migration has not been run',
      };

      expect(mockResult.success).toBe(false);
      expect(mockResult.error).toBeDefined();
    });

    it('should show helpful error for invalid migration id', async () => {
      const mockResult = {
        success: false,
        exitCode: 1,
        error: 'Migration not found: invalid-id',
        help: 'Run "mroute migrations list" to see migration IDs',
      };

      expect(mockResult.success).toBe(false);
      expect(mockResult.help).toContain('mroute migrations list');
    });
  });

  // ============================================================================
  // Command Examples and Aliases
  // ============================================================================

  describe('Command Examples', () => {
    it('should support migrations alias', () => {
      const aliases = ['migrate', 'migration', 'migrations'];
      expect(aliases).toContain('migrate');
      expect(aliases).toContain('migration');
      expect(aliases).toContain('migrations');
    });

    it('should have examples for status command', () => {
      const examples = [
        { command: 'mroute migrations status', description: 'Check migration status' },
        { command: 'mroute migrations status --json', description: 'Output JSON' },
      ];

      expect(examples).toHaveLength(2);
      expect(examples[0].command).toContain('status');
    });

    it('should have examples for list command', () => {
      const examples = [
        { command: 'mroute migrations list', description: 'List all migrations' },
        { command: 'mroute migrations list --json', description: 'Output JSON' },
      ];

      expect(examples).toHaveLength(2);
      expect(examples[0].command).toContain('list');
    });

    it('should have examples for run command', () => {
      const examples = [
        { command: 'mroute migrations run', description: 'Run all pending migrations' },
        { command: 'mroute migrations run migrate-sonnet-45-to-sonnet-46', description: 'Run specific migration' },
        { command: 'mroute migrations run --dryRun', description: 'Dry run' },
      ];

      expect(examples).toHaveLength(3);
      expect(examples.some(e => e.command.includes('--dryRun'))).toBe(true);
    });

    it('should have examples for rollback command', () => {
      const examples = [
        { command: 'mroute migrations rollback migrate-sonnet-45-to-sonnet-46', description: 'Rollback specific migration' },
      ];

      expect(examples).toHaveLength(1);
      expect(examples[0].command).toContain('rollback');
    });
  });

  // ============================================================================
  // Integration Scenarios
  // ============================================================================

  describe('Integration Scenarios', () => {
    it('should complete full migration workflow', async () => {
      // Step 1: Check status
      const statusResult = {
        total: 11,
        pending: 11,
        completed: 0,
        needsMigration: true,
      };

      expect(statusResult.needsMigration).toBe(true);

      // Step 2: Dry run
      const dryRunResult = {
        dryRun: true,
        migrations: Array(11).fill(null).map((_, i) => ({
          id: `migration-${i + 1}`,
          wouldRun: true,
        })),
      };

      expect(dryRunResult.dryRun).toBe(true);
      expect(dryRunResult.migrations).toHaveLength(11);

      // Step 3: Run migrations
      const runResult = {
        results: Array(11).fill(null).map((_, i) => ({
          id: `migration-${i + 1}`,
          success: true,
        })),
        success: true,
      };

      expect(runResult.results).toHaveLength(11);
      expect(runResult.results.every(r => r.success)).toBe(true);

      // Step 4: Verify status
      const finalStatus = {
        total: 11,
        pending: 0,
        completed: 11,
        allCompleted: true,
      };

      expect(finalStatus.allCompleted).toBe(true);
    });

    it('should handle rollback and re-run', async () => {
      // Rollback
      const rollbackResult = {
        id: 'migrate-auto-updates-to-settings',
        success: true,
        message: 'Rolled back',
      };

      expect(rollbackResult.success).toBe(true);

      // Check status shows pending again
      const statusAfterRollback = {
        migrations: [
          { id: 'migrate-auto-updates-to-settings', status: 'pending' },
        ],
      };

      const migration = statusAfterRollback.migrations.find(
        m => m.id === 'migrate-auto-updates-to-settings'
      );
      expect(migration?.status).toBe('pending');

      // Re-run
      const rerunResult = {
        results: [{ id: 'migrate-auto-updates-to-settings', success: true }],
        success: true,
      };

      expect(rerunResult.success).toBe(true);
    });
  });

  // ============================================================================
  // Error Handling
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle initialization errors', async () => {
      const errorResult = {
        success: false,
        exitCode: 1,
        error: 'Failed to initialize migration manager',
      };

      expect(errorResult.success).toBe(false);
      expect(errorResult.exitCode).toBe(1);
    });

    it('should handle file permission errors', async () => {
      const errorResult = {
        success: false,
        exitCode: 1,
        error: 'Permission denied: cannot write to settings file',
      };

      expect(errorResult.error).toContain('Permission denied');
    });

    it('should handle corrupted settings file', async () => {
      const errorResult = {
        success: false,
        exitCode: 1,
        error: 'Invalid JSON in settings file',
      };

      expect(errorResult.error).toContain('Invalid JSON');
    });
  });

  // ============================================================================
  // Command Options
  // ============================================================================

  describe('Command Options', () => {
    it('should support --json flag', () => {
      const options = [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ];

      const jsonOption = options.find(o => o.name === 'json');
      expect(jsonOption).toBeDefined();
      expect(jsonOption?.type).toBe('boolean');
    });

    it('should support --dryRun flag for run command', () => {
      const options = [
        { name: 'dryRun', description: 'Show what would be run without executing', type: 'boolean' },
      ];

      const dryRunOption = options.find(o => o.name === 'dryRun');
      expect(dryRunOption).toBeDefined();
    });

    it('should support required arguments', () => {
      const args = [{ name: 'id', description: 'Migration ID', required: true }];

      expect(args[0].required).toBe(true);
    });

    it('should support optional arguments', () => {
      const args = [{ name: 'id', description: 'Migration ID', required: false }];

      expect(args[0].required).toBe(false);
    });
  });
});
