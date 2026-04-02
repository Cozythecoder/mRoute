/**
 * mRoute CLI - Migrations Command
 * Run and check migration status
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { MigrationManager, allMigrations } from '@mroute/core';

const manager = new MigrationManager();

// Register all migrations
for (const migration of allMigrations) {
  manager.register(migration);
}

async function statusAction(ctx: CommandContext): Promise<CommandResult> {
  try {
    await manager.initialize();
    const status = await manager.getStatus();

    const pending = status.filter(s => s.status === 'pending');
    const completed = status.filter(s => s.status === 'completed');
    const failed = status.filter(s => s.status === 'failed');

    if (ctx.flags.json) {
      return {
        success: true,
        data: {
          total: status.length,
          pending: pending.length,
          completed: completed.length,
          failed: failed.length,
          needsMigration: pending.length > 0,
          allCompleted: completed.length === status.length && status.length > 0,
          migrations: status,
        },
      };
    }

    output.writeln(output.bold('Migration Status'));
    output.writeln();

    const summaryLines = [
      `Total: ${output.highlight(String(status.length))}`,
      `Pending: ${pending.length > 0 ? output.warning(String(pending.length)) : output.dim('0')}`,
      `Completed: ${completed.length > 0 ? output.success(String(completed.length)) : output.dim('0')}`,
      `Failed: ${failed.length > 0 ? output.error(String(failed.length)) : output.dim('0')}`,
    ];

    output.printBox(summaryLines.join('\n'), 'Summary');
    output.writeln();

    if (pending.length > 0) {
      output.writeln(output.bold('Pending Migrations:'));
      for (const migration of pending) {
        output.writeln(`  ${output.highlight(migration.id)} - ${migration.name}`);
        output.writeln(`    ${output.dim(migration.description)}`);
      }
      output.writeln();
      output.printInfo('Run "mroute migrations run" to apply pending migrations');
    }

    if (failed.length > 0) {
      output.writeln(output.error('Failed Migrations:'));
      for (const migration of failed) {
        output.writeln(`  ${output.error(migration.id)}`);
        if (migration.error) {
          output.writeln(`    ${output.dim(migration.error)}`);
        }
      }
    }

    if (completed.length === status.length && status.length > 0) {
      output.printSuccess('All migrations are complete');
    }

    return { success: true };
  } catch (error) {
    output.printError(error instanceof Error ? error.message : 'Failed to get migration status');
    return { success: false, exitCode: 1 };
  }
}

async function listAction(ctx: CommandContext): Promise<CommandResult> {
  try {
    await manager.initialize();
    const status = await manager.getStatus();

    if (ctx.flags.json) {
      return { success: true, data: status };
    }

    output.writeln(output.bold('All Migrations'));
    output.writeln();

    for (const migration of status) {
      const statusColor =
        migration.status === 'completed'
          ? output.success
          : migration.status === 'failed'
            ? output.error
            : migration.status === 'pending'
              ? output.warning
              : output.dim;

      output.writeln(`${statusColor(migration.id)} (${migration.status})`);
      output.writeln(`  ${migration.name}`);
      output.writeln(`  ${output.dim(migration.description)}`);
      output.writeln(`  Type: ${migration.type} | Version: ${migration.version}`);

      if (migration.lastRun) {
        output.writeln(`  Last Run: ${output.dim(new Date(migration.lastRun).toLocaleString())}`);
      }

      if (migration.error) {
        output.writeln(`  ${output.error('Error: ' + migration.error)}`);
      }

      output.writeln();
    }

    return { success: true };
  } catch (error) {
    output.printError(error instanceof Error ? error.message : 'Failed to list migrations');
    return { success: false, exitCode: 1 };
  }
}

async function runAction(ctx: CommandContext): Promise<CommandResult> {
  const migrationId = ctx.args[0];
  const dryRun = ctx.flags.dryRun || false;

  try {
    await manager.initialize();

    if (dryRun) {
      output.writeln(output.bold('Migration Dry Run'));
      output.writeln();
    } else {
      output.writeln(output.bold('Running Migrations'));
      output.writeln();
    }

    if (migrationId) {
      // Run specific migration
      if (dryRun) {
        output.printInfo(`Would run migration: ${output.highlight(migrationId)}`);
        return { success: true };
      }

      const spinner = output.spinner.start(`Running migration ${migrationId}...`);
      const result = await manager.runMigration(migrationId);
      spinner.stop();

      if (result.success) {
        output.printSuccess(`Migration ${migrationId} completed successfully`);
        if (result.message) {
          output.printInfo(result.message);
        }
        return { success: true };
      } else {
        output.printError(`Migration ${migrationId} failed`);
        if (result.message) {
          output.printError(result.message);
        }
        return { success: false, exitCode: 1 };
      }
    } else {
      // Run all pending migrations
      const status = await manager.getStatus();
      const pending = status.filter(s => s.status === 'pending');

      if (pending.length === 0) {
        output.printSuccess('No pending migrations');
        return { success: true };
      }

      output.writeln(`Found ${output.highlight(String(pending.length))} pending migration(s)`);
      output.writeln();

      if (dryRun) {
        output.writeln(output.bold('Would run:'));
        for (const migration of pending) {
          output.writeln(`  ${output.highlight(migration.id)} - ${migration.name}`);
        }
        return { success: true };
      }

      const results = await manager.runPending();
      let successCount = 0;
      let failureCount = 0;

      for (let i = 0; i < results.length; i++) {
        const result = results[i]!;
        const migration = pending[i];

        if (result.success) {
          successCount++;
          output.printSuccess(`[OK] ${migration?.id || `migration-${i}`}`);
          if (result.message) {
            output.writeln(`     ${output.dim(result.message)}`);
          }
        } else {
          failureCount++;
          output.printError(`[FAIL] ${migration?.id || `migration-${i}`}`);
          if (result.message) {
            output.writeln(`     ${output.dim(result.message)}`);
          }
        }
      }

      output.writeln();
      output.writeln(`Results: ${output.success(String(successCount))} success, ${failureCount > 0 ? output.error(String(failureCount)) : output.dim('0')} failed`);

      return { success: failureCount === 0 };
    }
  } catch (error) {
    output.printError(error instanceof Error ? error.message : 'Failed to run migrations');
    return { success: false, exitCode: 1 };
  }
}

async function rollbackAction(ctx: CommandContext): Promise<CommandResult> {
  const migrationId = ctx.args[0];

  if (!migrationId) {
    output.printError('Usage: mroute migrations rollback <migration-id>');
    output.printInfo('Run "mroute migrations list" to see migration IDs');
    return { success: false, exitCode: 1 };
  }

  try {
    await manager.initialize();

    output.writeln(output.bold(`Rolling back migration: ${migrationId}`));
    output.writeln();

    const spinner = output.spinner.start('Rolling back...');
    const result = await manager.rollback(migrationId);
    spinner.stop();

    if (result.success) {
      output.printSuccess('Rollback completed successfully');
      if (result.message) {
        output.printInfo(result.message);
      }
      return { success: true };
    } else {
      output.printError('Rollback failed');
      if (result.message) {
        output.printError(result.message);
      }
      return { success: false, exitCode: 1 };
    }
  } catch (error) {
    output.printError(error instanceof Error ? error.message : 'Failed to rollback migration');
    return { success: false, exitCode: 1 };
  }
}

export const migrationsCommand: Command = {
  name: 'migrations',
  description: 'Manage configuration and model migrations',
  category: 'config',
  aliases: ['migrate', 'migration'],
  options: [
    { name: 'json', description: 'Output in JSON format', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'status',
      description: 'Show migration status',
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: statusAction,
    },
    {
      name: 'list',
      description: 'List all migrations',
      aliases: ['ls'],
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: listAction,
    },
    {
      name: 'run',
      description: 'Run pending migrations',
      args: [{ name: 'id', description: 'Migration ID to run (optional, runs all pending if omitted)', type: 'string' }],
      options: [
        { name: 'dryRun', description: 'Show what would be run without executing', type: 'boolean' },
      ],
      action: runAction,
    },
    {
      name: 'rollback',
      description: 'Rollback a specific migration',
      args: [{ name: 'id', description: 'Migration ID to rollback', type: 'string', required: true }],
      action: rollbackAction,
    },
  ],
  examples: [
    { command: 'mroute migrations status', description: 'Check migration status' },
    { command: 'mroute migrations list', description: 'List all migrations' },
    { command: 'mroute migrations run', description: 'Run all pending migrations' },
    { command: 'mroute migrations run migrate-sonnet-45-to-sonnet-46', description: 'Run specific migration' },
    { command: 'mroute migrations rollback migrate-sonnet-45-to-sonnet-46', description: 'Rollback specific migration' },
  ],
  action: statusAction,
};
