/**
 * Database utilities for mRoute storage layer
 * Uses SQLite (better-sqlite3) for local storage
 * Falls back to JSON files if SQLite is not available
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { homedir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';

// =============================================================================
// Types
// =============================================================================

export interface Activity {
  id: string;
  timestamp: number;
  type: string;
  user?: string;
  status: 'pending' | 'active' | 'completed' | 'failed';
  metadata?: Record<string, unknown>;
  related_id?: string;
}

export interface Provider {
  id: string;
  name: string;
  type: string;
  api_key?: string;
  endpoint_url?: string;
  config?: Record<string, unknown>;
  status: 'active' | 'inactive' | 'error';
  created_at?: number;
  updated_at?: number;
}

export interface Workflow {
  id: string;
  name: string;
  definition: Record<string, unknown>;
  created_at: number;
  updated_at: number;
}

export interface WorkflowRun {
  id: string;
  workflow_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  started_at: number;
  ended_at?: number;
  logs?: string;
  result?: Record<string, unknown>;
}

export interface Agent {
  id: string;
  name: string;
  type: string;
  process_id?: number;
  status: 'idle' | 'running' | 'stopped' | 'error';
  spawned_at: number;
  config?: Record<string, unknown>;
}

export interface Setting {
  key: string;
  value: unknown;
  updated_at: number;
}

export interface ApiKey {
  id: string;
  name: string;
  key_hash: string;
  permissions: string[];
  created_at: number;
}

export interface Memory {
  id: string;
  content: string;
  embedding?: number[];
  metadata?: Record<string, unknown>;
  created_at: number;
}

// Query options
export interface QueryOptions {
  where?: Record<string, unknown>;
  orderBy?: { column: string; direction?: 'ASC' | 'DESC' };
  limit?: number;
  offset?: number;
}

// Storage mode
export type StorageMode = 'sqlite' | 'json';

// =============================================================================
// Storage Configuration
// =============================================================================

const MROUTE_DIR = join(homedir(), '.mroute');
const DATA_DIR = join(MROUTE_DIR, 'data');
const BACKUP_DIR = join(MROUTE_DIR, 'backups');

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Ensure the .mroute directory exists
 */
export function ensureMRouteDir(): string {
  if (!existsSync(MROUTE_DIR)) {
    mkdirSync(MROUTE_DIR, { recursive: true });
  }
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!existsSync(BACKUP_DIR)) {
    mkdirSync(BACKUP_DIR, { recursive: true });
  }
  return MROUTE_DIR;
}

/**
 * Generate a unique ID
 */
export function generateId(): string {
  return `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;
}

/**
 * Hash a string (for API keys)
 */
export function hashString(str: string): string {
  return createHash('sha256').update(str).digest('hex');
}

// =============================================================================
// JSON Storage Fallback
// =============================================================================

class JsonStorage {
  private dataDir: string;

  constructor(dataDir: string = DATA_DIR) {
    this.dataDir = dataDir;
    ensureMRouteDir();
  }

  private getFilePath(table: string): string {
    return join(this.dataDir, `${table}.json`);
  }

  private readTable<T>(table: string): T[] {
    const filePath = this.getFilePath(table);
    if (!existsSync(filePath)) {
      return [];
    }
    try {
      const content = readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as T[];
    } catch {
      return [];
    }
  }

  private writeTable<T>(table: string, data: T[]): void {
    const filePath = this.getFilePath(table);
    writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  createTable(table: string): void {
    const filePath = this.getFilePath(table);
    if (!existsSync(filePath)) {
      writeFileSync(filePath, '[]', 'utf-8');
    }
  }

  insert<T extends { id: string }>(table: string, data: T): T {
    const records = this.readTable<T>(table);
    records.push(data);
    this.writeTable(table, records);
    return data;
  }

  update<T extends { id: string }>(table: string, id: string, data: Partial<T>): T | null {
    const records = this.readTable<T>(table);
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return null;
    records[index] = { ...records[index]!, ...data };
    this.writeTable(table, records);
    return records[index]!;
  }

  delete<T extends { id: string }>(table: string, id: string): boolean {
    const records = this.readTable<T>(table);
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return false;
    records.splice(index, 1);
    this.writeTable(table, records);
    return true;
  }

  query<T>(table: string, options: QueryOptions = {}): T[] {
    let records = this.readTable<T>(table);

    // Apply where filter
    if (options.where) {
      records = records.filter((r) => {
        for (const [key, value] of Object.entries(options.where!)) {
          if ((r as Record<string, unknown>)[key] !== value) {
            return false;
          }
        }
        return true;
      });
    }

    // Apply ordering
    if (options.orderBy) {
      records.sort((a, b) => {
        const aVal = (a as Record<string, unknown>)[options.orderBy!.column];
        const bVal = (b as Record<string, unknown>)[options.orderBy!.column];
        if (aVal === bVal) return 0;
        const result = aVal < bVal ? -1 : 1;
        return options.orderBy!.direction === 'DESC' ? -result : result;
      });
    }

    // Apply offset and limit
    if (options.offset) {
      records = records.slice(options.offset);
    }
    if (options.limit) {
      records = records.slice(0, options.limit);
    }

    return records;
  }

  getById<T extends { id: string }>(table: string, id: string): T | null {
    const records = this.readTable<T>(table);
    return records.find((r) => r.id === id) ?? null;
  }

  count(table: string, options: QueryOptions = {}): number {
    return this.query(table, options).length;
  }

  getAllTables(): string[] {
    if (!existsSync(this.dataDir)) {
      return [];
    }
    return readdirSync(this.dataDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => basename(f, '.json'));
  }

  backup(backupPath: string): void {
    const tables = this.getAllTables();
    const backup: Record<string, unknown[]> = {};
    for (const table of tables) {
      backup[table] = this.readTable(table);
    }
    writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf-8');
  }

  restore(backupPath: string): void {
    const content = readFileSync(backupPath, 'utf-8');
    const backup = JSON.parse(content) as Record<string, unknown[]>;
    for (const [table, data] of Object.entries(backup)) {
      this.writeTable(table, data);
    }
  }
}

// =============================================================================
// SQLite Storage
// =============================================================================

let Database: typeof import('better-sqlite3').default | null = null;

// Try to import better-sqlite3
try {
  const betterSqlite3 = await import('better-sqlite3');
  Database = betterSqlite3.default;
} catch {
  Database = null;
}

class SqliteStorage {
  private db: import('better-sqlite3').default | null = null;
  private dbPath: string;

  constructor(dbPath: string = join(MROUTE_DIR, 'mroute.db')) {
    this.dbPath = dbPath;
    ensureMRouteDir();
    this.connect();
  }

  private connect(): void {
    if (!Database) {
      throw new Error('better-sqlite3 is not available');
    }
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
  }

  isConnected(): boolean {
    return this.db !== null;
  }

  createTable(table: string, schema: string): void {
    if (!this.db) return;
    this.db.exec(`CREATE TABLE IF NOT EXISTS ${table} (${schema})`);
  }

  insert<T extends Record<string, unknown>>(table: string, data: T): T {
    if (!this.db) throw new Error('Database not connected');

    const columns = Object.keys(data);
    const placeholders = columns.map(() => '?').join(', ');
    const values = Object.values(data);

    const stmt = this.db.prepare(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`
    );
    stmt.run(...values);

    return data;
  }

  update<T extends Record<string, unknown>>(
    table: string,
    id: string,
    data: Partial<T>,
    idColumn = 'id'
  ): boolean {
    if (!this.db) return false;

    const columns = Object.keys(data);
    const setClause = columns.map((c) => `${c} = ?`).join(', ');
    const values = [...Object.values(data), id];

    const stmt = this.db.prepare(
      `UPDATE ${table} SET ${setClause} WHERE ${idColumn} = ?`
    );
    const result = stmt.run(...values);

    return result.changes > 0;
  }

  delete(table: string, id: string, idColumn = 'id'): boolean {
    if (!this.db) return false;

    const stmt = this.db.prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`);
    const result = stmt.run(id);

    return result.changes > 0;
  }

  query<T>(table: string, options: QueryOptions = {}): T[] {
    if (!this.db) return [];

    let sql = `SELECT * FROM ${table}`;
    const params: unknown[] = [];

    // Build WHERE clause
    if (options.where && Object.keys(options.where).length > 0) {
      const conditions = Object.keys(options.where).map((key) => {
        params.push(options.where![key]);
        return `${key} = ?`;
      });
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }

    // Build ORDER BY clause
    if (options.orderBy) {
      sql += ` ORDER BY ${options.orderBy.column} ${options.orderBy.direction ?? 'ASC'}`;
    }

    // Build LIMIT and OFFSET
    if (options.limit) {
      sql += ` LIMIT ${options.limit}`;
      if (options.offset) {
        sql += ` OFFSET ${options.offset}`;
      }
    }

    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  getById<T>(table: string, id: string, idColumn = 'id'): T | null {
    if (!this.db) return null;

    const stmt = this.db.prepare(`SELECT * FROM ${table} WHERE ${idColumn} = ?`);
    const result = stmt.get(id);

    return (result as T) ?? null;
  }

  count(table: string, options: QueryOptions = {}): number {
    if (!this.db) return 0;

    let sql = `SELECT COUNT(*) as count FROM ${table}`;
    const params: unknown[] = [];

    if (options.where && Object.keys(options.where).length > 0) {
      const conditions = Object.keys(options.where).map((key) => {
        params.push(options.where![key]);
        return `${key} = ?`;
      });
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }

    const stmt = this.db.prepare(sql);
    const result = stmt.get(...params) as { count: number };

    return result?.count ?? 0;
  }

  exec(sql: string): void {
    if (!this.db) return;
    this.db.exec(sql);
  }

  prepare(sql: string): import('better-sqlite3').Statement | null {
    if (!this.db) return null;
    return this.db.prepare(sql);
  }

  transaction<T>(fn: () => T): T {
    if (!this.db) throw new Error('Database not connected');
    return this.db.transaction(fn)();
  }

  getAllTables(): string[] {
    if (!this.db) return [];

    const stmt = this.db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    const results = stmt.all() as { name: string }[];

    return results.map((r) => r.name);
  }

  backup(backupPath: string): void {
    if (!this.db) return;
    this.db.backup(backupPath);
  }

  restore(backupPath: string): void {
    if (!this.db) return;

    // Close current connection
    this.db.close();

    // Copy backup file to current db path
    const content = readFileSync(backupPath);
    writeFileSync(this.dbPath, content);

    // Reconnect
    this.connect();
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

// =============================================================================
// Storage Manager - Main Interface
// =============================================================================

export class StorageManager {
  private mode: StorageMode;
  private jsonStorage: JsonStorage;
  private sqliteStorage: SqliteStorage | null = null;

  constructor() {
    ensureMRouteDir();

    // Try SQLite first, fall back to JSON
    if (Database) {
      try {
        this.sqliteStorage = new SqliteStorage();
        this.mode = 'sqlite';
        console.log('[Storage] Using SQLite backend');
      } catch (error) {
        console.warn('[Storage] SQLite failed, using JSON fallback:', error);
        this.mode = 'json';
      }
    } else {
      console.log('[Storage] Using JSON fallback (SQLite not available)');
      this.mode = 'json';
    }

    this.jsonStorage = new JsonStorage();
  }

  getMode(): StorageMode {
    return this.mode;
  }

  isSqlite(): boolean {
    return this.mode === 'sqlite' && this.sqliteStorage?.isConnected() === true;
  }

  // Table creation with schemas (SQLite only)
  createTable(table: string, schema?: string): void {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      this.sqliteStorage.createTable(
        table,
        schema ?? 'id TEXT PRIMARY KEY, data TEXT'
      );
    } else {
      this.jsonStorage.createTable(table);
    }
  }

  // Generic CRUD operations
  insert<T extends { id: string }>(table: string, data: T): T {
    // Add timestamps if not present
    const record = {
      ...data,
      ...(this.isSqlite()
        ? {}
        : { created_at: Date.now(), updated_at: Date.now() }),
    } as T;

    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.insert(table, record) as T;
    } else {
      return this.jsonStorage.insert(table, record);
    }
  }

  update<T extends { id: string }>(table: string, id: string, data: Partial<T>): T | null {
    const updateData = {
      ...data,
      ...(this.isSqlite() ? {} : { updated_at: Date.now() }),
    };

    if (this.mode === 'sqlite' && this.sqliteStorage) {
      const existing = this.sqliteStorage.getById<T>(table, id);
      if (!existing) return null;
      this.sqliteStorage.update(table, id, updateData);
      return { ...existing, ...updateData } as T;
    } else {
      return this.jsonStorage.update(table, id, updateData);
    }
  }

  delete<T extends { id: string }>(table: string, id: string): boolean {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.delete(table, id);
    } else {
      return this.jsonStorage.delete<T>(table, id);
    }
  }

  query<T>(table: string, options: QueryOptions = {}): T[] {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.query<T>(table, options);
    } else {
      return this.jsonStorage.query<T>(table, options);
    }
  }

  getById<T extends { id: string }>(table: string, id: string): T | null {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.getById<T>(table, id);
    } else {
      return this.jsonStorage.getById<T>(table, id);
    }
  }

  count(table: string, options: QueryOptions = {}): number {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.count(table, options);
    } else {
      return this.jsonStorage.count(table, options);
    }
  }

  // Transaction support (SQLite only)
  transaction<T>(fn: () => T): T {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.transaction(fn);
    }
    // JSON fallback - just execute without transaction
    return fn();
  }

  // Get all tables
  getAllTables(): string[] {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      return this.sqliteStorage.getAllTables();
    } else {
      return this.jsonStorage.getAllTables();
    }
  }

  // Backup and restore
  backup(backupName?: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = join(BACKUP_DIR, backupName ?? `backup-${timestamp}.json`);

    if (this.mode === 'sqlite' && this.sqliteStorage) {
      const sqliteBackupPath = backupPath.replace('.json', '.db');
      this.sqliteStorage.backup(sqliteBackupPath);
      return sqliteBackupPath;
    } else {
      this.jsonStorage.backup(backupPath);
      return backupPath;
    }
  }

  restore(backupPath: string): void {
    if (this.mode === 'sqlite' && this.sqliteStorage) {
      this.sqliteStorage.restore(backupPath);
    } else {
      this.jsonStorage.restore(backupPath);
    }
  }

  // List available backups
  listBackups(): Array<{ name: string; path: string; size: number; created: Date }> {
    if (!existsSync(BACKUP_DIR)) {
      return [];
    }

    const files = readdirSync(BACKUP_DIR);
    return files
      .map((f) => {
        const path = join(BACKUP_DIR, f);
        const stat = statSync(path);
        return {
          name: f,
          path,
          size: stat.size,
          created: stat.mtime,
        };
      })
      .sort((a, b) => b.created.getTime() - a.created.getTime());
  }

  // Close connection
  close(): void {
    if (this.sqliteStorage) {
      this.sqliteStorage.close();
    }
  }
}

// =============================================================================
// Typed Storage Clients
// =============================================================================

export class ActivityStorage {
  private storage: StorageManager;
  private table = 'activities';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       timestamp INTEGER NOT NULL,
       type TEXT NOT NULL,
       user TEXT,
       status TEXT NOT NULL,
       metadata TEXT,
       related_id TEXT`
    );
  }

  create(activity: Omit<Activity, 'id'>): Activity {
    const record: Activity = {
      ...activity,
      id: generateId(),
    };

    // Serialize metadata for SQLite
    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).metadata = JSON.stringify(
        activity.metadata ?? {}
      );
    }

    return this.storage.insert(this.table, record);
  }

  update(id: string, data: Partial<Activity>): Activity | null {
    const updateData: Record<string, unknown> = { ...data };
    if (data.metadata && this.storage.isSqlite()) {
      updateData.metadata = JSON.stringify(data.metadata);
    }
    return this.storage.update<Activity>(this.table, id, updateData as Partial<Activity>);
  }

  delete(id: string): boolean {
    return this.storage.delete<Activity>(this.table, id);
  }

  getById(id: string): Activity | null {
    const result = this.storage.getById<Activity>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.metadata === 'string') {
      result.metadata = JSON.parse(result.metadata);
    }
    return result;
  }

  list(options: QueryOptions = {}): Activity[] {
    const results = this.storage.query<Activity>(this.table, {
      ...options,
      orderBy: options.orderBy ?? { column: 'timestamp', direction: 'DESC' },
    });

    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.metadata === 'string') {
        r.metadata = JSON.parse(r.metadata);
      }
      return r;
    });
  }

  count(options: QueryOptions = {}): number {
    return this.storage.count(this.table, options);
  }
}

export class ProviderStorage {
  private storage: StorageManager;
  private table = 'providers';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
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
  }

  create(provider: Omit<Provider, 'id' | 'created_at' | 'updated_at'>): Provider {
    const now = Date.now();
    const record: Provider = {
      ...provider,
      id: generateId(),
      created_at: now,
      updated_at: now,
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).config = JSON.stringify(provider.config ?? {});
    }

    return this.storage.insert(this.table, record);
  }

  update(id: string, data: Partial<Provider>): Provider | null {
    const updateData: Record<string, unknown> = {
      ...data,
      updated_at: Date.now(),
    };

    if (data.config && this.storage.isSqlite()) {
      updateData.config = JSON.stringify(data.config);
    }

    const result = this.storage.update<Provider>(this.table, id, updateData as Partial<Provider>);
    if (result && this.storage.isSqlite() && typeof result.config === 'string') {
      result.config = JSON.parse(result.config);
    }
    return result;
  }

  delete(id: string): boolean {
    return this.storage.delete<Provider>(this.table, id);
  }

  getById(id: string): Provider | null {
    const result = this.storage.getById<Provider>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.config === 'string') {
      result.config = JSON.parse(result.config);
    }
    return result;
  }

  getByName(name: string): Provider | null {
    const results = this.storage.query<Provider>(this.table, { where: { name } });
    const result = results[0] ?? null;
    if (result && this.storage.isSqlite() && typeof result.config === 'string') {
      result.config = JSON.parse(result.config);
    }
    return result;
  }

  list(options: QueryOptions = {}): Provider[] {
    const results = this.storage.query<Provider>(this.table, options);
    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.config === 'string') {
        r.config = JSON.parse(r.config);
      }
      return r;
    });
  }

  count(options: QueryOptions = {}): number {
    return this.storage.count(this.table, options);
  }
}

export class WorkflowStorage {
  private storage: StorageManager;
  private table = 'workflows';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       definition TEXT NOT NULL,
       created_at INTEGER NOT NULL,
       updated_at INTEGER NOT NULL`
    );
  }

  create(workflow: Omit<Workflow, 'id' | 'created_at' | 'updated_at'>): Workflow {
    const now = Date.now();
    const record: Workflow = {
      ...workflow,
      id: generateId(),
      created_at: now,
      updated_at: now,
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).definition = JSON.stringify(workflow.definition);
    }

    return this.storage.insert(this.table, record);
  }

  update(id: string, data: Partial<Workflow>): Workflow | null {
    const updateData: Record<string, unknown> = {
      ...data,
      updated_at: Date.now(),
    };

    if (data.definition && this.storage.isSqlite()) {
      updateData.definition = JSON.stringify(data.definition);
    }

    const result = this.storage.update<Workflow>(this.table, id, updateData as Partial<Workflow>);
    if (result && this.storage.isSqlite() && typeof result.definition === 'string') {
      result.definition = JSON.parse(result.definition);
    }
    return result;
  }

  delete(id: string): boolean {
    return this.storage.delete<Workflow>(this.table, id);
  }

  getById(id: string): Workflow | null {
    const result = this.storage.getById<Workflow>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.definition === 'string') {
      result.definition = JSON.parse(result.definition);
    }
    return result;
  }

  list(options: QueryOptions = {}): Workflow[] {
    const results = this.storage.query<Workflow>(this.table, options);
    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.definition === 'string') {
        r.definition = JSON.parse(r.definition);
      }
      return r;
    });
  }

  count(): number {
    return this.storage.count(this.table);
  }
}

export class WorkflowRunStorage {
  private storage: StorageManager;
  private table = 'workflow_runs';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       workflow_id TEXT NOT NULL,
       status TEXT NOT NULL,
       started_at INTEGER NOT NULL,
       ended_at INTEGER,
       logs TEXT,
       result TEXT`
    );
  }

  create(run: Omit<WorkflowRun, 'id'>): WorkflowRun {
    const record: WorkflowRun = {
      ...run,
      id: generateId(),
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).result = JSON.stringify(run.result ?? {});
    }

    return this.storage.insert(this.table, record);
  }

  update(id: string, data: Partial<WorkflowRun>): WorkflowRun | null {
    const updateData: Record<string, unknown> = { ...data };

    if (data.result && this.storage.isSqlite()) {
      updateData.result = JSON.stringify(data.result);
    }

    const result = this.storage.update<WorkflowRun>(
      this.table,
      id,
      updateData as Partial<WorkflowRun>
    );
    if (result && this.storage.isSqlite() && typeof result.result === 'string') {
      result.result = JSON.parse(result.result);
    }
    return result;
  }

  delete(id: string): boolean {
    return this.storage.delete<WorkflowRun>(this.table, id);
  }

  getById(id: string): WorkflowRun | null {
    const result = this.storage.getById<WorkflowRun>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.result === 'string') {
      result.result = JSON.parse(result.result);
    }
    return result;
  }

  listByWorkflow(workflowId: string, options: QueryOptions = {}): WorkflowRun[] {
    const results = this.storage.query<WorkflowRun>(this.table, {
      ...options,
      where: { ...options.where, workflow_id: workflowId },
      orderBy: options.orderBy ?? { column: 'started_at', direction: 'DESC' },
    });

    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.result === 'string') {
        r.result = JSON.parse(r.result);
      }
      return r;
    });
  }

  list(options: QueryOptions = {}): WorkflowRun[] {
    const results = this.storage.query<WorkflowRun>(this.table, {
      ...options,
      orderBy: options.orderBy ?? { column: 'started_at', direction: 'DESC' },
    });

    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.result === 'string') {
        r.result = JSON.parse(r.result);
      }
      return r;
    });
  }

  count(options: QueryOptions = {}): number {
    return this.storage.count(this.table, options);
  }
}

export class AgentStorage {
  private storage: StorageManager;
  private table = 'agents';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       type TEXT NOT NULL,
       process_id INTEGER,
       status TEXT NOT NULL,
       spawned_at INTEGER NOT NULL,
       config TEXT`
    );
  }

  create(agent: Omit<Agent, 'id'>): Agent {
    const record: Agent = {
      ...agent,
      id: generateId(),
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).config = JSON.stringify(agent.config ?? {});
    }

    return this.storage.insert(this.table, record);
  }

  update(id: string, data: Partial<Agent>): Agent | null {
    const updateData: Record<string, unknown> = { ...data };

    if (data.config && this.storage.isSqlite()) {
      updateData.config = JSON.stringify(data.config);
    }

    const result = this.storage.update<Agent>(this.table, id, updateData as Partial<Agent>);
    if (result && this.storage.isSqlite() && typeof result.config === 'string') {
      result.config = JSON.parse(result.config);
    }
    return result;
  }

  delete(id: string): boolean {
    return this.storage.delete<Agent>(this.table, id);
  }

  getById(id: string): Agent | null {
    const result = this.storage.getById<Agent>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.config === 'string') {
      result.config = JSON.parse(result.config);
    }
    return result;
  }

  list(options: QueryOptions = {}): Agent[] {
    const results = this.storage.query<Agent>(this.table, options);
    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.config === 'string') {
        r.config = JSON.parse(r.config);
      }
      return r;
    });
  }

  listByStatus(status: Agent['status']): Agent[] {
    return this.list({ where: { status } });
  }

  count(options: QueryOptions = {}): number {
    return this.storage.count(this.table, options);
  }
}

export class SettingsStorage {
  private storage: StorageManager;
  private table = 'settings';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `key TEXT PRIMARY KEY,
       value TEXT NOT NULL,
       updated_at INTEGER NOT NULL`
    );
  }

  set(key: string, value: unknown): Setting {
    const record: Setting = {
      key,
      value,
      updated_at: Date.now(),
    };

    if (this.storage.isSqlite()) {
      const sqliteValue = JSON.stringify(value);
      const stmt = this.storage['sqliteStorage']?.prepare(
        `INSERT OR REPLACE INTO ${this.table} (key, value, updated_at) VALUES (?, ?, ?)`
      );
      stmt?.run(key, sqliteValue, record.updated_at);
      return record;
    }

    // JSON fallback
    const existing = this.get(key);
    if (existing) {
      this.storage.update<Setting>(this.table, key, {
        value,
        updated_at: record.updated_at,
      });
    } else {
      this.storage.insert(this.table, record);
    }
    return record;
  }

  get(key: string): Setting | null {
    if (this.storage.isSqlite()) {
      const result = this.storage.getById<Setting>(this.table, key);
      if (result && typeof result.value === 'string') {
        result.value = JSON.parse(result.value);
      }
      return result;
    }

    // JSON fallback
    const results = this.storage.query<Setting>(this.table, { where: { key } });
    return results[0] ?? null;
  }

  getAll(): Record<string, unknown> {
    const results = this.storage.query<Setting>(this.table);
    const settings: Record<string, unknown> = {};
    for (const s of results) {
      let value = s.value;
      if (this.storage.isSqlite() && typeof value === 'string') {
        value = JSON.parse(value);
      }
      settings[s.key] = value;
    }
    return settings;
  }

  delete(key: string): boolean {
    return this.storage.delete<Setting>(this.table, key);
  }
}

export class ApiKeyStorage {
  private storage: StorageManager;
  private table = 'api_keys';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       key_hash TEXT NOT NULL UNIQUE,
       permissions TEXT NOT NULL,
       created_at INTEGER NOT NULL`
    );
  }

  create(apiKey: Omit<ApiKey, 'id' | 'created_at'>): ApiKey {
    const record: ApiKey = {
      ...apiKey,
      id: generateId(),
      created_at: Date.now(),
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).permissions = JSON.stringify(apiKey.permissions);
    }

    return this.storage.insert(this.table, record);
  }

  delete(id: string): boolean {
    return this.storage.delete<ApiKey>(this.table, id);
  }

  getById(id: string): ApiKey | null {
    const result = this.storage.getById<ApiKey>(this.table, id);
    if (result && this.storage.isSqlite() && typeof result.permissions === 'string') {
      result.permissions = JSON.parse(result.permissions);
    }
    return result;
  }

  getByHash(keyHash: string): ApiKey | null {
    const results = this.storage.query<ApiKey>(this.table, { where: { key_hash: keyHash } });
    const result = results[0] ?? null;
    if (result && this.storage.isSqlite() && typeof result.permissions === 'string') {
      result.permissions = JSON.parse(result.permissions);
    }
    return result;
  }

  list(options: QueryOptions = {}): ApiKey[] {
    const results = this.storage.query<ApiKey>(this.table, options);
    return results.map((r) => {
      if (this.storage.isSqlite() && typeof r.permissions === 'string') {
        r.permissions = JSON.parse(r.permissions);
      }
      return r;
    });
  }

  count(): number {
    return this.storage.count(this.table);
  }
}

export class MemoryStorage {
  private storage: StorageManager;
  private table = 'memory';

  constructor(storage: StorageManager) {
    this.storage = storage;
    this.storage.createTable(
      this.table,
      `id TEXT PRIMARY KEY,
       content TEXT NOT NULL,
       embedding TEXT,
       metadata TEXT,
       created_at INTEGER NOT NULL`
    );
  }

  create(memory: Omit<Memory, 'id' | 'created_at'>): Memory {
    const record: Memory = {
      ...memory,
      id: generateId(),
      created_at: Date.now(),
    };

    if (this.storage.isSqlite()) {
      (record as Record<string, unknown>).embedding = memory.embedding
        ? JSON.stringify(memory.embedding)
        : null;
      (record as Record<string, unknown>).metadata = JSON.stringify(memory.metadata ?? {});
    }

    return this.storage.insert(this.table, record);
  }

  delete(id: string): boolean {
    return this.storage.delete<Memory>(this.table, id);
  }

  getById(id: string): Memory | null {
    const result = this.storage.getById<Memory>(this.table, id);
    if (result) {
      if (this.storage.isSqlite()) {
        if (typeof result.embedding === 'string') {
          result.embedding = JSON.parse(result.embedding);
        }
        if (typeof result.metadata === 'string') {
          result.metadata = JSON.parse(result.metadata);
        }
      }
    }
    return result;
  }

  list(options: QueryOptions = {}): Memory[] {
    const results = this.storage.query<Memory>(this.table, {
      ...options,
      orderBy: options.orderBy ?? { column: 'created_at', direction: 'DESC' },
    });

    return results.map((r) => {
      if (this.storage.isSqlite()) {
        if (typeof r.embedding === 'string') {
          r.embedding = JSON.parse(r.embedding);
        }
        if (typeof r.metadata === 'string') {
          r.metadata = JSON.parse(r.metadata);
        }
      }
      return r;
    });
  }

  searchByContent(query: string, limit = 10): Memory[] {
    // Simple content search (for now, without vector search)
    const all = this.list();
    const queryLower = query.toLowerCase();
    return all
      .filter((m) => m.content.toLowerCase().includes(queryLower))
      .slice(0, limit);
  }

  count(): number {
    return this.storage.count(this.table);
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let globalStorageManager: StorageManager | null = null;

export function getStorageManager(): StorageManager {
  if (!globalStorageManager) {
    globalStorageManager = new StorageManager();
  }
  return globalStorageManager;
}

// Typed storage clients
export function getActivityStorage(): ActivityStorage {
  return new ActivityStorage(getStorageManager());
}

export function getProviderStorage(): ProviderStorage {
  return new ProviderStorage(getStorageManager());
}

export function getWorkflowStorage(): WorkflowStorage {
  return new WorkflowStorage(getStorageManager());
}

export function getWorkflowRunStorage(): WorkflowRunStorage {
  return new WorkflowRunStorage(getStorageManager());
}

export function getAgentStorage(): AgentStorage {
  return new AgentStorage(getStorageManager());
}

export function getSettingsStorage(): SettingsStorage {
  return new SettingsStorage(getStorageManager());
}

export function getApiKeyStorage(): ApiKeyStorage {
  return new ApiKeyStorage(getStorageManager());
}

export function getMemoryStorage(): MemoryStorage {
  return new MemoryStorage(getStorageManager());
}

// Export the MROUTE_DIR for external use
export { MROUTE_DIR, DATA_DIR, BACKUP_DIR };
