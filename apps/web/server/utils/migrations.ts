/**
 * Database migration system for mRoute
 * Manages schema updates and versioning for SQLite and JSON storage
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MROUTE_DIR, getStorageManager, type StorageManager, type StorageMode } from './db';

// =============================================================================
// Types
// =============================================================================

export interface Migration {
  version: number;
  name: string;
  up: (storage: StorageManager, mode: StorageMode) => void | Promise<void>;
  down: (storage: StorageManager, mode: StorageMode) => void | Promise<void>;
}

export interface MigrationRecord {
  version: number;
  name: string;
  applied_at: number;
}

export interface MigrationStatus {
  currentVersion: number;
  targetVersion: number;
  pending: number[];
  applied: number[];
  isLatest: boolean;
}

// =============================================================================
// Migration Registry
// =============================================================================

const MIGRATIONS_DIR = join(MROUTE_DIR, 'migrations');
const SCHEMA_VERSION_FILE = join(MROUTE_DIR, 'schema-version.json');

// Migration registry - all migrations in order
const migrations: Migration[] = [
  // Version 1: Initial schema
  {
    version: 1,
    name: 'initial_schema',
    up: (storage, mode) => {
      if (mode === 'sqlite') {
        // Activities table
        storage.createTable(
          'activities',
          `id TEXT PRIMARY KEY,
           timestamp INTEGER NOT NULL,
           type TEXT NOT NULL,
           user TEXT,
           status TEXT NOT NULL,
           metadata TEXT,
           related_id TEXT`
        );

        // Providers table
        storage.createTable(
          'providers',
          `id TEXT PRIMARY KEY,
           name TEXT NOT NULL UNIQUE,
           type TEXT NOT NULL,
           api_key TEXT,
           endpoint_url TEXT,
           config TEXT,
           status TEXT NOT NULL,
           created_at INTEGER,
           updated_at INTEGER`
        );

        // Workflows table
        storage.createTable(
          'workflows',
          `id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           definition TEXT NOT NULL,
           created_at INTEGER NOT NULL,
           updated_at INTEGER NOT NULL`
        );

        // Workflow runs table
        storage.createTable(
          'workflow_runs',
          `id TEXT PRIMARY KEY,
           workflow_id TEXT NOT NULL,
           status TEXT NOT NULL,
           started_at INTEGER NOT NULL,
           ended_at INTEGER,
           logs TEXT,
           result TEXT`
        );

        // Agents table
        storage.createTable(
          'agents',
          `id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           type TEXT NOT NULL,
           process_id INTEGER,
           status TEXT NOT NULL,
           spawned_at INTEGER NOT NULL,
           config TEXT`
        );

        // Settings table
        storage.createTable(
          'settings',
          `key TEXT PRIMARY KEY,
           value TEXT NOT NULL,
           updated_at INTEGER NOT NULL`
        );

        // API keys table
        storage.createTable(
          'api_keys',
          `id TEXT PRIMARY KEY,
           name TEXT NOT NULL,
           key_hash TEXT NOT NULL UNIQUE,
           permissions TEXT NOT NULL,
           created_at INTEGER NOT NULL`
        );

        // Memory table
        storage.createTable(
          'memory',
          `id TEXT PRIMARY KEY,
           content TEXT NOT NULL,
           embedding TEXT,
           metadata TEXT,
           created_at INTEGER NOT NULL`
        );
      } else {
        // JSON fallback - tables are created on demand
        const tables = [
          'activities',
          'providers',
          'workflows',
          'workflow_runs',
          'agents',
          'settings',
          'api_keys',
          'memory',
        ];
        for (const table of tables) {
          storage.createTable(table);
        }
      }
    },
    down: (storage, mode) => {
      if (mode === 'sqlite') {
        // Drop all tables in reverse order
        const tables = [
          'memory',
          'api_keys',
          'settings',
          'agents',
          'workflow_runs',
          'workflows',
          'providers',
          'activities',
        ];
        for (const table of tables) {
          storage.exec?.(`DROP TABLE IF EXISTS ${table}`);
        }
      }
      // JSON fallback - no action needed
    },
  },

  // Version 2: Add indexes
  {
    version: 2,
    name: 'add_indexes',
    up: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_activities_timestamp ON activities(timestamp)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_activities_type ON activities(type)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_activities_status ON activities(status)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_providers_name ON providers(name)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_providers_status ON providers(status)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_workflows_name ON workflows(name)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_workflow_runs_workflow_id ON workflow_runs(workflow_id)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_workflow_runs_status ON workflow_runs(status)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_workflow_runs_started_at ON workflow_runs(started_at)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_agents_type ON agents(type)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_memory_created_at ON memory(created_at)');
      }
      // JSON fallback - no indexes needed
    },
    down: (storage, mode) => {
      if (mode === 'sqlite') {
        const indexes = [
          'idx_activities_timestamp',
          'idx_activities_type',
          'idx_activities_status',
          'idx_providers_name',
          'idx_providers_status',
          'idx_workflows_name',
          'idx_workflow_runs_workflow_id',
          'idx_workflow_runs_status',
          'idx_workflow_runs_started_at',
          'idx_agents_status',
          'idx_agents_type',
          'idx_memory_created_at',
        ];
        for (const index of indexes) {
          storage.exec?.(`DROP INDEX IF EXISTS ${index}`);
        }
      }
    },
  },

  // Version 3: Add provider metrics
  {
    version: 3,
    name: 'add_provider_metrics',
    up: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.createTable(
          'provider_metrics',
          `id TEXT PRIMARY KEY,
           provider_id TEXT NOT NULL,
           timestamp INTEGER NOT NULL,
           request_count INTEGER DEFAULT 0,
           error_count INTEGER DEFAULT 0,
           avg_latency REAL,
           total_tokens INTEGER DEFAULT 0,
           metadata TEXT`
        );
        storage.exec?.(
          'CREATE INDEX IF NOT EXISTS idx_provider_metrics_provider_id ON provider_metrics(provider_id)'
        );
        storage.exec?.(
          'CREATE INDEX IF NOT EXISTS idx_provider_metrics_timestamp ON provider_metrics(timestamp)'
        );
      } else {
        storage.createTable('provider_metrics');
      }
    },
    down: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.exec?.('DROP INDEX IF EXISTS idx_provider_metrics_provider_id');
        storage.exec?.('DROP INDEX IF EXISTS idx_provider_metrics_timestamp');
        storage.exec?.('DROP TABLE IF EXISTS provider_metrics');
      }
    },
  },

  // Version 4: Add user sessions table
  {
    version: 4,
    name: 'add_user_sessions',
    up: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.createTable(
          'user_sessions',
          `id TEXT PRIMARY KEY,
           user_id TEXT NOT NULL,
           token TEXT NOT NULL UNIQUE,
           created_at INTEGER NOT NULL,
           expires_at INTEGER NOT NULL,
           last_activity INTEGER,
           ip_address TEXT,
           user_agent TEXT`
        );
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at)');
      } else {
        storage.createTable('user_sessions');
      }
    },
    down: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.exec?.('DROP INDEX IF EXISTS idx_user_sessions_user_id');
        storage.exec?.('DROP INDEX IF EXISTS idx_user_sessions_token');
        storage.exec?.('DROP INDEX IF EXISTS idx_user_sessions_expires_at');
        storage.exec?.('DROP TABLE IF EXISTS user_sessions');
      }
    },
  },

  // Version 5: Add request logs table
  {
    version: 5,
    name: 'add_request_logs',
    up: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.createTable(
          'request_logs',
          `id TEXT PRIMARY KEY,
           timestamp INTEGER NOT NULL,
           method TEXT NOT NULL,
           path TEXT NOT NULL,
           status_code INTEGER,
           duration_ms INTEGER,
           provider_id TEXT,
           model TEXT,
           tokens_input INTEGER,
           tokens_output INTEGER,
           error_message TEXT,
           user_id TEXT`
        );
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_request_logs_timestamp ON request_logs(timestamp)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_request_logs_provider_id ON request_logs(provider_id)');
        storage.exec?.('CREATE INDEX IF NOT EXISTS idx_request_logs_user_id ON request_logs(user_id)');
      } else {
        storage.createTable('request_logs');
      }
    },
    down: (storage, mode) => {
      if (mode === 'sqlite') {
        storage.exec?.('DROP INDEX IF EXISTS idx_request_logs_timestamp');
        storage.exec?.('DROP INDEX IF EXISTS idx_request_logs_provider_id');
        storage.exec?.('DROP INDEX IF EXISTS idx_request_logs_user_id');
        storage.exec?.('DROP TABLE IF EXISTS request_logs');
      }
    },
  },
];

// =============================================================================
// Migration Manager
// =============================================================================

export class MigrationManager {
  private storage: StorageManager;
  private migrationsTable = 'migrations';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.ensureMigrationsTable();
  }

  private ensureMigrationsTable(): void {
    if (this.storage.isSqlite()) {
      this.storage.createTable(
        this.migrationsTable,
        `version INTEGER PRIMARY KEY,
         name TEXT NOT NULL,
         applied_at INTEGER NOT NULL`
      );
    } else {
      this.storage.createTable(this.migrationsTable);
    }
  }

  private getAppliedMigrations(): MigrationRecord[] {
    return this.storage.query<MigrationRecord>(this.migrationsTable, {
      orderBy: { column: 'version', direction: 'ASC' },
    });
  }

  private recordMigration(migration: Migration): void {
    const record: MigrationRecord = {
      version: migration.version,
      name: migration.name,
      applied_at: Date.now(),
    };

    if (this.storage.isSqlite()) {
      const stmt = (this.storage as Record<string, unknown>)['sqliteStorage']?.prepare(
        `INSERT OR REPLACE INTO ${this.migrationsTable} (version, name, applied_at) VALUES (?, ?, ?)`
      );
      stmt?.run(record.version, record.name, record.applied_at);
    } else {
      // Check if exists
      const existing = this.storage.query<MigrationRecord>(this.migrationsTable, {
        where: { version: record.version },
      });
      if (existing.length > 0) {
        this.storage.update<MigrationRecord>(this.migrationsTable, String(record.version), record);
      } else {
        this.storage.insert(this.migrationsTable, record as unknown as { id: string });
      }
    }
  }

  private removeMigration(version: number): void {
    this.storage.delete<MigrationRecord & { id: string }>(
      this.migrationsTable,
      String(version)
    );
  }

  /**
   * Get current migration status
   */
  getStatus(): MigrationStatus {
    const applied = this.getAppliedMigrations();
    const appliedVersions = applied.map((m) => m.version);

    const pending = migrations
      .filter((m) => !appliedVersions.includes(m.version))
      .map((m) => m.version);

    const currentVersion = applied.length > 0 ? Math.max(...appliedVersions) : 0;
    const targetVersion =
      migrations.length > 0 ? Math.max(...migrations.map((m) => m.version)) : 0;

    return {
      currentVersion,
      targetVersion,
      pending,
      applied: appliedVersions,
      isLatest: pending.length === 0,
    };
  }

  /**
   * Run all pending migrations
   */
  async migrate(): Promise<{
    success: boolean;
    migrated: number[];
    error?: string;
  }> {
    const status = this.getStatus();
    const migrated: number[] = [];

    if (status.isLatest) {
      return { success: true, migrated: [] };
    }

    const pendingMigrations = migrations.filter((m) => status.pending.includes(m.version));

    for (const migration of pendingMigrations) {
      try {
        await this.storage.transaction(async () => {
          await migration.up(this.storage, this.storage.getMode());
          this.recordMigration(migration);
        });
        migrated.push(migration.version);
        console.log(`[Migration] Applied version ${migration.version}: ${migration.name}`);
      } catch (error) {
        console.error(`[Migration] Failed version ${migration.version}:`, error);
        return {
          success: false,
          migrated,
          error: `Migration ${migration.version} failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }

    return { success: true, migrated };
  }

  /**
   * Rollback to a specific version
   */
  async rollback(targetVersion: number): Promise<{
    success: boolean;
    rolledBack: number[];
    error?: string;
  }> {
    const status = this.getStatus();
    const rolledBack: number[] = [];

    // Find migrations to rollback (applied and > target version)
    const toRollback = migrations
      .filter((m) => status.applied.includes(m.version) && m.version > targetVersion)
      .sort((a, b) => b.version - a.version); // Reverse order

    for (const migration of toRollback) {
      try {
        await this.storage.transaction(async () => {
          await migration.down(this.storage, this.storage.getMode());
          this.removeMigration(migration.version);
        });
        rolledBack.push(migration.version);
        console.log(`[Migration] Rolled back version ${migration.version}: ${migration.name}`);
      } catch (error) {
        console.error(`[Migration] Rollback failed for version ${migration.version}:`, error);
        return {
          success: false,
          rolledBack,
          error: `Rollback ${migration.version} failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }

    return { success: true, rolledBack };
  }

  /**
   * Get migration history
   */
  getHistory(): MigrationRecord[] {
    return this.getAppliedMigrations();
  }

  /**
   * Force a specific version (dangerous - for recovery only)
   */
  forceVersion(version: number): void {
    const existing = this.getAppliedMigrations();
    const targetMigration = migrations.find((m) => m.version === version);

    if (!targetMigration) {
      throw new Error(`Migration version ${version} not found`);
    }

    // Clear all migrations at or above this version
    for (const m of existing) {
      if (m.version >= version) {
        this.removeMigration(m.version);
      }
    }

    // Record the target migration
    this.recordMigration(targetMigration);
  }
}

// =============================================================================
// Schema Version File (for JSON storage fallback)
// =============================================================================

interface SchemaVersionFile {
  version: number;
  updated_at: number;
  migrations_applied: number[];
}

export function readSchemaVersion(): SchemaVersionFile | null {
  if (!existsSync(SCHEMA_VERSION_FILE)) {
    return null;
  }
  try {
    const content = readFileSync(SCHEMA_VERSION_FILE, 'utf-8');
    return JSON.parse(content) as SchemaVersionFile;
  } catch {
    return null;
  }
}

export function writeSchemaVersion(version: number, migrationsApplied: number[]): void {
  const data: SchemaVersionFile = {
    version,
    updated_at: Date.now(),
    migrations_applied: migrationsApplied,
  };
  writeFileSync(SCHEMA_VERSION_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// =============================================================================
// Backup/Restore Functions
// =============================================================================

/**
 * Create a full backup of all data
 */
export function createBackup(backupName?: string): string {
  const storage = getStorageManager();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = backupName ?? `full-backup-${timestamp}`;

  // Backup using storage manager
  const backupPath = storage.backup(name);

  // Also backup schema version if using JSON
  if (!storage.isSqlite()) {
    const schemaVersion = readSchemaVersion();
    if (schemaVersion) {
      const versionBackupPath = join(MROUTE_DIR, 'backups', `${name}-schema.json`);
      writeFileSync(versionBackupPath, JSON.stringify(schemaVersion, null, 2), 'utf-8');
    }
  }

  console.log(`[Backup] Created: ${backupPath}`);
  return backupPath;
}

/**
 * Restore from a backup
 */
export function restoreBackup(backupPath: string): void {
  const storage = getStorageManager();
  storage.restore(backupPath);
  console.log(`[Backup] Restored from: ${backupPath}`);
}

/**
 * List available backups
 */
export function listBackups(): Array<{
  name: string;
  path: string;
  size: number;
  created: Date;
  type: 'sqlite' | 'json';
}> {
  const storage = getStorageManager();
  return storage.listBackups().map((b) => ({
    ...b,
    type: b.name.endsWith('.db') ? 'sqlite' : 'json',
  }));
}

// =============================================================================
// Initialization
// =============================================================================

let globalMigrationManager: MigrationManager | null = null;

export function getMigrationManager(): MigrationManager {
  if (!globalMigrationManager) {
    globalMigrationManager = new MigrationManager(getStorageManager());
  }
  return globalMigrationManager;
}

/**
 * Initialize the database - run migrations and ensure schema is up to date
 */
export async function initializeDatabase(): Promise<{
  success: boolean;
  mode: StorageMode;
  version: number;
  error?: string;
}> {
  try {
    // Ensure .mroute directory exists
    if (!existsSync(MROUTE_DIR)) {
      mkdirSync(MROUTE_DIR, { recursive: true });
    }

    const storage = getStorageManager();
    const mode = storage.getMode();

    // Run migrations
    const migrationManager = getMigrationManager();
    const result = await migrationManager.migrate();

    if (!result.success) {
      return {
        success: false,
        mode,
        version: 0,
        error: result.error,
      };
    }

    const status = migrationManager.getStatus();

    console.log(`[Database] Initialized (${mode}) at version ${status.currentVersion}`);

    return {
      success: true,
      mode,
      version: status.currentVersion,
    };
  } catch (error) {
    console.error('[Database] Initialization failed:', error);
    return {
      success: false,
      mode: 'json',
      version: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// Extend StorageManager type to include exec method
declare module './db' {
  interface StorageManager {
    exec(sql: string): void;
  }
}

// Re-export from db.ts
export { getStorageManager, StorageManager } from './db';
