/**
 * CLI Migration Startup Check
 * Optional automatic migration detection and running on startup
 */

import { MigrationManager, allMigrations } from '@mroute/core';
import { output } from './output.js';

const manager = new MigrationManager();

// Register all migrations
for (const migration of allMigrations) {
  manager.register(migration);
}

export interface StartupCheckOptions {
  autoRun?: boolean;
  dryRun?: boolean;
  silent?: boolean;
}

/**
 * Check for pending migrations on CLI startup
 */
export async function checkMigrationsOnStartup(options: StartupCheckOptions = {}): Promise<boolean> {
  const { autoRun = false, dryRun = false, silent = false } = options;

  try {
    await manager.initialize();
    const status = await manager.getStatus();
    const pending = status.filter(s => s.status === 'pending');

    if (pending.length === 0) {
      return true;
    }

    if (!silent) {
      output.writeln();
      output.writeln(output.warning(`Found ${pending.length} pending migration(s):`));
      for (const migration of pending) {
        output.writeln(`  - ${migration.name} (${migration.type})`);
      }
      output.writeln();
    }

    if (dryRun) {
      if (!silent) {
        output.printInfo('Dry run mode - migrations would be applied on actual run');
      }
      return true;
    }

    if (autoRun) {
      if (!silent) {
        output.writeln(output.bold('Auto-running pending migrations...'));
      }

      const results = await manager.runPending();
      const successCount = results.filter(r => r.success).length;
      const failureCount = results.length - successCount;

      if (!silent) {
        for (let i = 0; i < results.length; i++) {
          const result = results[i];
          const migration = pending[i];

          if (!result) {
            output.printError(`[FAIL] ${migration?.name || `migration-${i}`}: No result`);
            continue;
          }

          if (result.success) {
            output.printSuccess(`[OK] ${migration?.name || `migration-${i}`}`);
          } else {
            output.printError(`[FAIL] ${migration?.name || `migration-${i}`}: ${result.message}`);
          }
        }

        if (failureCount === 0) {
          output.printSuccess('All migrations completed successfully');
        } else {
          output.printError(`${failureCount} migration(s) failed`);
          output.printInfo('Run "mroute migrations status" for more details');
        }
      }

      return failureCount === 0;
    } else {
      if (!silent) {
        output.printInfo('Run "mroute migrations run" to apply pending migrations');
      }
      return true;
    }
  } catch (error) {
    if (!silent) {
      output.printError(`Failed to check migrations: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    return false;
  }
}

/**
 * Get pending migration count without running them
 */
export async function getPendingMigrationCount(): Promise<number> {
  try {
    await manager.initialize();
    const status = await manager.getStatus();
    return status.filter(s => s.status === 'pending').length;
  } catch {
    return 0;
  }
}

/**
 * Run automatic migration check on CLI startup
 * Respects environment variables for configuration
 */
export async function runStartupMigrationCheck(): Promise<void> {
  const autoRun = process.env.MROUTE_AUTO_MIGRATE === 'true';
  const dryRun = process.env.MROUTE_MIGRATE_DRY_RUN === 'true';
  const silent = process.env.MROUTE_MIGRATE_SILENT === 'true';
  const skipCheck = process.env.MROUTE_SKIP_MIGRATION_CHECK === 'true';

  if (skipCheck) {
    return;
  }

  await checkMigrationsOnStartup({ autoRun, dryRun, silent });
}
