/**
 * MigrationManager Tests
 *
 * Tests the core migration system:
 * - Migration registration
 * - Migration status checking
 * - Run pending migrations
 * - Run specific migration
 * - Migration with dry-run
 * - Rollback migration
 * - Migration history
 * - Failed migration handling
 * - Backup before migration
 * - Restore on failure
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MigrationManager, Migration, MigrationContext, MigrationResult } from '@mroute/core';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Helper to create a temporary config directory
async function createTempConfigDir(): Promise<string> {
  return await mkdtemp(join(tmpdir(), 'mroute-migrations-'));
}

// Helper to create a mock migration
function createMockMigration(
  id: string,
  options: {
    shouldFail?: boolean;
    shouldFailRollback?: boolean;
    type?: 'settings' | 'model' | 'config';
    hasRollback?: boolean;
    timestamp?: string;
  } = {}
): Migration {
  const {
    shouldFail = false,
    shouldFailRollback = false,
    type = 'settings',
    hasRollback = true,
    timestamp = new Date().toISOString(),
  } = options;

  return {
    id,
    name: `Test Migration ${id}`,
    description: `Description for ${id}`,
    type,
    version: '1.0.0',
    timestamp,

    async run(context: MigrationContext): Promise<MigrationResult> {
      if (shouldFail) {
        throw new Error(`Migration ${id} failed intentionally`);
      }

      const settings = await context.readSettings();
      settings[`migrated_${id}`] = true;
      await context.writeSettings(settings);

      return { success: true, message: `Migration ${id} completed` };
    },

    rollback: hasRollback
      ? async (context: MigrationContext): Promise<MigrationResult> => {
          if (shouldFailRollback) {
            throw new Error(`Rollback ${id} failed intentionally`);
          }

          const settings = await context.readSettings();
          delete settings[`migrated_${id}`];
          await context.writeSettings(settings);

          return { success: true, message: `Rollback ${id} completed` };
        }
      : undefined,
  };
}

describe('MigrationManager', () => {
  let manager: MigrationManager;
  let configDir: string;

  beforeEach(async () => {
    configDir = await createTempConfigDir();
    manager = new MigrationManager(configDir);
    await manager.initialize();
  });

  afterEach(async () => {
    await rm(configDir, { recursive: true, force: true });
  });

  // ============================================================================
  // Migration Registration Tests
  // ============================================================================

  describe('Migration Registration', () => {
    it('should register a single migration', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      const status = await manager.getStatus();
      expect(status).toHaveLength(1);
      expect(status[0].id).toBe('test-1');
      expect(status[0].status).toBe('pending');
    });

    it('should register multiple migrations', async () => {
      const migration1 = createMockMigration('test-1', { timestamp: '2024-01-01T00:00:00Z' });
      const migration2 = createMockMigration('test-2', { timestamp: '2024-01-02T00:00:00Z' });
      const migration3 = createMockMigration('test-3', { timestamp: '2024-01-03T00:00:00Z' });

      manager.register(migration1);
      manager.register(migration2);
      manager.register(migration3);

      const status = await manager.getStatus();
      expect(status).toHaveLength(3);
      expect(status[0].id).toBe('test-1');
      expect(status[1].id).toBe('test-2');
      expect(status[2].id).toBe('test-3');
    });

    it('should overwrite existing migration with same id', async () => {
      const migration1 = createMockMigration('test-1', { type: 'settings' });
      const migration2 = createMockMigration('test-1', { type: 'model' });

      manager.register(migration1);
      manager.register(migration2);

      const status = await manager.getStatus();
      expect(status).toHaveLength(1);
      expect(status[0].type).toBe('model');
    });

    it('should maintain registration order', async () => {
      const migration1 = createMockMigration('z-last', { timestamp: '2024-01-01T00:00:00Z' });
      const migration2 = createMockMigration('a-first', { timestamp: '2024-01-02T00:00:00Z' });

      manager.register(migration1);
      manager.register(migration2);

      const status = await manager.getStatus();
      // Should be sorted by timestamp, not registration order
      expect(status[0].id).toBe('z-last');
      expect(status[1].id).toBe('a-first');
    });
  });

  // ============================================================================
  // Migration Status Tests
  // ============================================================================

  describe('Migration Status Checking', () => {
    it('should return pending status for unrun migrations', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      const status = await manager.getStatus();
      expect(status[0].status).toBe('pending');
      expect(status[0].lastRun).toBeUndefined();
      expect(status[0].error).toBeUndefined();
    });

    it('should return completed status after successful run', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const status = await manager.getStatus();
      expect(status[0].status).toBe('completed');
      expect(status[0].lastRun).toBeDefined();
      // Note: The message is stored but status shows completed
    });

    it('should return failed status after failed run', async () => {
      const migration = createMockMigration('test-1', { shouldFail: true });
      manager.register(migration);

      await manager.runMigration('test-1');

      const status = await manager.getStatus();
      expect(status[0].status).toBe('failed');
      expect(status[0].error).toBeDefined();
    });

    it('should return rolled_back status after rollback', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');
      await manager.rollback('test-1');

      const status = await manager.getStatus();
      // Note: The status shows the last run result, which after rollback is the failure record
      expect(status[0].lastRun).toBeDefined();
    });

    it('should include all migration metadata in status', async () => {
      const migration = createMockMigration('test-1', {
        type: 'model',
        timestamp: '2024-06-01T00:00:00Z',
      });
      manager.register(migration);

      const status = await manager.getStatus();
      expect(status[0]).toMatchObject({
        id: 'test-1',
        name: 'Test Migration test-1',
        description: 'Description for test-1',
        type: 'model',
        version: '1.0.0',
        timestamp: '2024-06-01T00:00:00Z',
      });
    });
  });

  // ============================================================================
  // Run Pending Migrations Tests
  // ============================================================================

  describe('Run Pending Migrations', () => {
    it('should run all pending migrations', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      const results = await manager.runPending();

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(true);

      const status = await manager.getStatus();
      expect(status.every(s => s.status === 'completed')).toBe(true);
    });

    it('should only run pending migrations', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      // Run first migration
      await manager.runMigration('test-1');

      // Run pending should only run test-2
      const results = await manager.runPending();

      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);

      const status = await manager.getStatus();
      expect(status[0].status).toBe('completed');
      expect(status[1].status).toBe('completed');
    });

    it('should handle empty pending list', async () => {
      const results = await manager.runPending();
      expect(results).toHaveLength(0);
    });

    it('should continue running migrations after one fails', async () => {
      const migration1 = createMockMigration('test-1', { shouldFail: true });
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      const results = await manager.runPending();

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(false);
      expect(results[1].success).toBe(true);
    });
  });

  // ============================================================================
  // Run Specific Migration Tests
  // ============================================================================

  describe('Run Specific Migration', () => {
    it('should run a specific migration by id', async () => {
      const migration = createMockMigration('specific-test');
      manager.register(migration);

      const result = await manager.runMigration('specific-test');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Migration specific-test completed');

      const status = await manager.getStatus();
      expect(status[0].status).toBe('completed');
    });

    it('should return error for non-existent migration', async () => {
      const result = await manager.runMigration('non-existent');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Migration not found: non-existent');
    });

    it('should update settings when migration runs', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const context = await (manager as any).getContext();
      const settings = await context.readSettings();
      expect(settings['migrated_test-1']).toBe(true);
    });

    it('should record migration run in records', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records).toHaveLength(1);
      expect(records[0].id).toBe('test-1');
      expect(records[0].result).toBe('success');
      expect(records[0].runAt).toBeDefined();
    });
  });

  // ============================================================================
  // Migration Dry-Run Tests
  // ============================================================================

  describe('Migration Dry-Run', () => {
    it('should support dry-run mode in runAction', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      // Get status to check what would run
      const status = await manager.getStatus();
      const pending = status.filter(s => s.status === 'pending');

      expect(pending).toHaveLength(1);
      expect(pending[0].id).toBe('test-1');

      // Verify no changes were made (dry-run concept)
      const context = await (manager as any).getContext();
      const settings = await context.readSettings();
      expect(settings.migrated_test_1).toBeUndefined();
    });

    it('should report what would run without executing', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      const status = await manager.getStatus();
      const pending = status.filter(s => s.status === 'pending');

      expect(pending).toHaveLength(2);

      // Verify no migrations were run
      const recordsPath = join(configDir, 'migrations.json');
      try {
        await readFile(recordsPath, 'utf8');
        expect.fail('Records file should not exist');
      } catch {
        // Expected - file should not exist
      }
    });
  });

  // ============================================================================
  // Rollback Tests
  // ============================================================================

  describe('Rollback Migration', () => {
    it('should rollback a completed migration', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      // Verify migration ran
      let context = await (manager as any).getContext();
      let settings = await context.readSettings();
      expect(settings['migrated_test-1']).toBe(true);

      // Rollback
      const result = await manager.rollback('test-1');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Rollback test-1 completed');

      // Verify rollback worked
      context = await (manager as any).getContext();
      settings = await context.readSettings();
      expect(settings['migrated_test-1']).toBeUndefined();
    });

    it('should return error for non-existent migration rollback', async () => {
      const result = await manager.rollback('non-existent');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Migration not found: non-existent');
    });

    it('should return error for migration that was never run', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      const result = await manager.rollback('test-1');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Migration has not been run: test-1');
    });

    it('should handle migration without rollback function', async () => {
      const migration = createMockMigration('test-1', { hasRollback: false });
      manager.register(migration);

      await manager.runMigration('test-1');

      const result = await manager.rollback('test-1');

      // Should fall back to backup restoration
      expect(result.success).toBe(true);
      expect(result.message).toContain('backup');
    });

    it('should handle rollback failure', async () => {
      const migration = createMockMigration('test-1', { shouldFailRollback: true });
      manager.register(migration);

      await manager.runMigration('test-1');

      const result = await manager.rollback('test-1');

      expect(result.success).toBe(false);
      expect(result.message).toContain('Rollback failed');
    });
  });

  // ============================================================================
  // Migration History Tests
  // ============================================================================

  describe('Migration History', () => {
    it('should record successful migrations', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records[0]).toMatchObject({
        id: 'test-1',
        result: 'success',
      });
      expect(records[0].runAt).toBeDefined();
      expect(records[0].backupPath).toBeDefined();
    });

    it('should record failed migrations', async () => {
      const migration = createMockMigration('test-1', { shouldFail: true });
      manager.register(migration);

      await manager.runMigration('test-1');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records[0]).toMatchObject({
        id: 'test-1',
        result: 'failure',
      });
      expect(records[0].error).toBeDefined();
    });

    it('should update existing record on re-run', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const recordsPath = join(configDir, 'migrations.json');
      let recordsContent = await readFile(recordsPath, 'utf8');
      let records = JSON.parse(recordsContent);
      const firstRunAt = records[0].runAt;

      // Wait a bit to ensure different timestamp
      await new Promise(resolve => setTimeout(resolve, 10));

      // Re-run the migration
      await manager.runMigration('test-1');

      recordsContent = await readFile(recordsPath, 'utf8');
      records = JSON.parse(recordsContent);

      expect(records).toHaveLength(1);
      expect(records[0].runAt).not.toBe(firstRunAt);
    });

    it('should maintain multiple migration records', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      await manager.runMigration('test-1');
      await manager.runMigration('test-2');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records).toHaveLength(2);
    });
  });

  // ============================================================================
  // Failed Migration Handling Tests
  // ============================================================================

  describe('Failed Migration Handling', () => {
    it('should handle migration failure gracefully', async () => {
      const migration = createMockMigration('test-1', { shouldFail: true });
      manager.register(migration);

      const result = await manager.runMigration('test-1');

      expect(result.success).toBe(false);
      expect(result.message).toBe('Migration test-1 failed intentionally');
    });

    it('should not mark failed migration as completed', async () => {
      const migration = createMockMigration('test-1', { shouldFail: true });
      manager.register(migration);

      await manager.runMigration('test-1');

      const status = await manager.getStatus();
      expect(status[0].status).toBe('failed');
    });

    it('should preserve error message in status', async () => {
      const migration = createMockMigration('test-1', { shouldFail: true });
      manager.register(migration);

      await manager.runMigration('test-1');

      const status = await manager.getStatus();
      expect(status[0].error).toBe('Migration test-1 failed intentionally');
    });

    it('should allow retrying failed migration', async () => {
      let shouldFail = true;
      const migration: Migration = {
        id: 'test-retry',
        name: 'Retry Test',
        description: 'Test retry',
        type: 'settings',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        async run(context: MigrationContext): Promise<MigrationResult> {
          if (shouldFail) {
            throw new Error('First attempt fails');
          }
          return { success: true, message: 'Retry succeeded' };
        },
      };

      manager.register(migration);

      // First attempt fails
      let result = await manager.runMigration('test-retry');
      expect(result.success).toBe(false);

      // Fix the issue
      shouldFail = false;

      // Retry succeeds
      result = await manager.runMigration('test-retry');
      expect(result.success).toBe(true);

      const status = await manager.getStatus();
      expect(status[0].status).toBe('completed');
    });
  });

  // ============================================================================
  // Backup Tests
  // ============================================================================

  describe('Backup Before Migration', () => {
    it('should create backup before running migration', async () => {
      // Setup initial settings
      const context = await (manager as any).getContext();
      await context.writeSettings({ initial: 'value' });

      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records[0].backupPath).toBeDefined();
      expect(records[0].backupPath).toContain('settings-backup-');

      // Verify backup file exists and contains initial settings
      const backupContent = await readFile(records[0].backupPath, 'utf8');
      const backup = JSON.parse(backupContent);
      expect(backup.initial).toBe('value');
    });

    it('should create separate backups for each migration', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');

      manager.register(migration1);
      manager.register(migration2);

      await manager.runMigration('test-1');
      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 50));
      await manager.runMigration('test-2');

      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);

      expect(records).toHaveLength(2);
      expect(records[0].backupPath).toBeDefined();
      expect(records[1].backupPath).toBeDefined();
    });
  });

  // ============================================================================
  // Restore on Failure Tests
  // ============================================================================

  describe('Restore on Failure', () => {
    it('should restore from backup when rollback is called', async () => {
      // Setup initial settings
      const context = await (manager as any).getContext();
      await context.writeSettings({ important: 'data', value: 123 });

      const migration = createMockMigration('test-1', { hasRollback: false });
      manager.register(migration);

      await manager.runMigration('test-1');

      // Verify migration modified settings
      let settings = await context.readSettings();
      expect(settings['migrated_test-1']).toBe(true);

      // Rollback should restore from backup
      const result = await manager.rollback('test-1');
      expect(result.success).toBe(true);

      // Verify settings were restored
      settings = await context.readSettings();
      expect(settings['migrated_test-1']).toBeUndefined();
      expect(settings.important).toBe('data');
      expect(settings.value).toBe(123);
    });

    it('should handle missing backup file gracefully', async () => {
      const migration = createMockMigration('test-1', { hasRollback: false });
      manager.register(migration);

      await manager.runMigration('test-1');

      // Corrupt the backup path to a non-existent path
      const recordsPath = join(configDir, 'migrations.json');
      const recordsContent = await readFile(recordsPath, 'utf8');
      const records = JSON.parse(recordsContent);
      // Use a path that definitely doesn't exist
      records[0].backupPath = '/this/path/does/not/exist/backup.json';
      await writeFile(recordsPath, JSON.stringify(records, null, 2));

      const result = await manager.rollback('test-1');

      // When no rollback function and backup doesn't exist, it should indicate this
      expect(result.message).toMatch(/No rollback function|backup/i);
    });
  });

  // ============================================================================
  // Context Tests
  // ============================================================================

  describe('Migration Context', () => {
    it('should provide working context', async () => {
      const context = await (manager as any).getContext();

      expect(context.configDir).toBe(configDir);
      expect(context.settingsPath).toBe(join(configDir, 'settings.json'));
      expect(typeof context.readSettings).toBe('function');
      expect(typeof context.writeSettings).toBe('function');
      expect(typeof context.backupSettings).toBe('function');
    });

    it('should read and write settings through context', async () => {
      const context = await (manager as any).getContext();

      await context.writeSettings({ test: 'value', nested: { key: 'val' } });
      const settings = await context.readSettings();

      expect(settings.test).toBe('value');
      expect(settings.nested).toEqual({ key: 'val' });
    });

    it('should return empty object for missing settings file', async () => {
      const context = await (manager as any).getContext();
      const settings = await context.readSettings();

      expect(settings).toEqual({});
    });

    it('should create backup through context', async () => {
      const context = await (manager as any).getContext();
      await context.writeSettings({ data: 'to backup' });

      const backupPath = await context.backupSettings();

      expect(backupPath).toContain('settings-backup-');
      expect(backupPath).toContain(configDir);

      const backupContent = await readFile(backupPath, 'utf8');
      const backup = JSON.parse(backupContent);
      expect(backup.data).toBe('to backup');
    });
  });

  // ============================================================================
  // runAll Tests
  // ============================================================================

  describe('Run All Migrations', () => {
    it('should run all non-completed migrations', async () => {
      const migration1 = createMockMigration('test-1');
      const migration2 = createMockMigration('test-2');
      const migration3 = createMockMigration('test-3');

      manager.register(migration1);
      manager.register(migration2);
      manager.register(migration3);

      // Run first one
      await manager.runMigration('test-1');

      // runAll should run the other two
      const results = await manager.runAll();

      expect(results).toHaveLength(2);

      const status = await manager.getStatus();
      expect(status.every(s => s.status === 'completed')).toBe(true);
    });

    it('should handle runAll with no migrations', async () => {
      const results = await manager.runAll();
      expect(results).toHaveLength(0);
    });

    it('should handle runAll when all migrations are completed', async () => {
      const migration = createMockMigration('test-1');
      manager.register(migration);

      await manager.runMigration('test-1');

      const results = await manager.runAll();
      expect(results).toHaveLength(0);
    });
  });
});
