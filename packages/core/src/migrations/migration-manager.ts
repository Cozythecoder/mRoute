/**
 * Migration System Core
 * Handles configuration and model preference migrations with rollback support
 */

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

// Migration types
export type MigrationType = 'settings' | 'model' | 'config';

export interface Migration {
  id: string;
  name: string;
  description: string;
  type: MigrationType;
  version: string;
  timestamp: string;
  run: (context: MigrationContext) => Promise<MigrationResult>;
  rollback?: (context: MigrationContext) => Promise<MigrationResult>;
}

export interface MigrationResult {
  success: boolean;
  message?: string;
  data?: Record<string, unknown>;
}

export interface MigrationContext {
  configDir: string;
  settingsPath: string;
  readSettings: () => Promise<Record<string, unknown>>;
  writeSettings: (settings: Record<string, unknown>) => Promise<void>;
  backupSettings: () => Promise<string>;
}

export interface MigrationStatus {
  id: string;
  name: string;
  description: string;
  type: MigrationType;
  version: string;
  timestamp: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'rolled_back';
  lastRun?: string;
  error?: string;
}

export interface MigrationRecord {
  id: string;
  runAt: string;
  result: 'success' | 'failure';
  error?: string;
  backupPath?: string;
}

export class MigrationManager {
  private configDir: string;
  private migrationsPath: string;
  private records: MigrationRecord[] = [];
  private migrations: Map<string, Migration> = new Map();

  constructor(configDir?: string) {
    this.configDir = configDir || join(homedir(), '.mroute');
    this.migrationsPath = join(this.configDir, 'migrations.json');
  }

  async initialize(): Promise<void> {
    await mkdir(this.configDir, { recursive: true });
    await this.loadRecords();
  }

  register(migration: Migration): void {
    this.migrations.set(migration.id, migration);
  }

  async getContext(): Promise<MigrationContext> {
    const settingsPath = join(this.configDir, 'settings.json');

    return {
      configDir: this.configDir,
      settingsPath,
      readSettings: async () => {
        try {
          const content = await readFile(settingsPath, 'utf8');
          return JSON.parse(content);
        } catch {
          return {};
        }
      },
      writeSettings: async (settings) => {
        await writeFile(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
      },
      backupSettings: async () => {
        const timestamp = Date.now();
        const backupPath = join(this.configDir, `settings-backup-${timestamp}.json`);
        const settings = await this.readSettingsSafe(settingsPath);
        await writeFile(backupPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
        return backupPath;
      },
    };
  }

  private async readSettingsSafe(path: string): Promise<Record<string, unknown>> {
    try {
      const content = await readFile(path, 'utf8');
      return JSON.parse(content);
    } catch {
      return {};
    }
  }

  async getStatus(): Promise<MigrationStatus[]> {
    const status: MigrationStatus[] = [];

    for (const migration of this.migrations.values()) {
      const record = this.records.find(r => r.id === migration.id);
      const migrationStatus: MigrationStatus = {
        id: migration.id,
        name: migration.name,
        description: migration.description,
        type: migration.type,
        version: migration.version,
        timestamp: migration.timestamp,
        status: record ? (record.result === 'success' ? 'completed' : 'failed') : 'pending',
        lastRun: record?.runAt,
        error: record?.error,
      };
      status.push(migrationStatus);
    }

    return status.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  async runMigration(id: string): Promise<MigrationResult> {
    const migration = this.migrations.get(id);
    if (!migration) {
      return { success: false, message: `Migration not found: ${id}` };
    }

    const context = await this.getContext();
    const backupPath = await context.backupSettings();

    try {
      const result = await migration.run(context);
      await this.recordMigration(id, result.success ? 'success' : 'failure', result.message, backupPath);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      await this.recordMigration(id, 'failure', message, backupPath);
      return { success: false, message };
    }
  }

  async runPending(): Promise<MigrationResult[]> {
    const status = await this.getStatus();
    const pending = status.filter(s => s.status === 'pending');
    const results: MigrationResult[] = [];

    for (const migration of pending) {
      results.push(await this.runMigration(migration.id));
    }

    return results;
  }

  async rollback(id: string): Promise<MigrationResult> {
    const migration = this.migrations.get(id);
    const record = this.records.find(r => r.id === id);

    if (!migration) {
      return { success: false, message: `Migration not found: ${id}` };
    }

    if (!record) {
      return { success: false, message: `Migration has not been run: ${id}` };
    }

    if (!migration.rollback) {
      if (record.backupPath) {
        try {
          await access(record.backupPath);
          const content = await readFile(record.backupPath, 'utf8');
          const context = await this.getContext();
          await writeFile(context.settingsPath, content, 'utf8');
          await this.recordMigration(id, 'failure', 'Rolled back via backup', undefined, true);
          return { success: true, message: 'Rolled back using backup file' };
        } catch {
          return { success: false, message: 'No rollback function or backup available' };
        }
      }
      return { success: false, message: 'No rollback function available' };
    }

    const context = await this.getContext();

    try {
      const result = await migration.rollback(context);
      await this.recordMigration(id, result.success ? 'success' : 'failure', 'Rolled back', undefined, true);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, message: `Rollback failed: ${message}` };
    }
  }

  async runAll(): Promise<MigrationResult[]> {
    const status = await this.getStatus();
    const migrations = status.filter(s => s.status !== 'completed');
    const results: MigrationResult[] = [];

    for (const migration of migrations) {
      results.push(await this.runMigration(migration.id));
    }

    return results;
  }

  private async loadRecords(): Promise<void> {
    try {
      const content = await readFile(this.migrationsPath, 'utf8');
      this.records = JSON.parse(content);
    } catch {
      this.records = [];
    }
  }

  private async saveRecords(): Promise<void> {
    await writeFile(this.migrationsPath, JSON.stringify(this.records, null, 2) + '\n', 'utf8');
  }

  private async recordMigration(
    id: string,
    result: 'success' | 'failure',
    error?: string,
    backupPath?: string,
    isRollback = false
  ): Promise<void> {
    const existingIndex = this.records.findIndex(r => r.id === id && !isRollback);

    const record: MigrationRecord = {
      id,
      runAt: new Date().toISOString(),
      result,
      error,
      backupPath,
    };

    if (existingIndex >= 0 && !isRollback) {
      this.records[existingIndex] = record;
    } else {
      this.records.push(record);
    }

    await this.saveRecords();
  }
}

// Migration registry singleton
export const migrationManager = new MigrationManager();
