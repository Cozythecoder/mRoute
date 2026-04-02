/**
 * File-based Permission Storage
 * Stores permission settings in the filesystem
 */

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  PermissionSettings,
  PendingApproval,
  PermissionDecisionRecord,
} from './types.js';
import type { PermissionStorage } from './manager.js';

interface StoredSettings {
  currentMode: string;
  rules: Array<{
    id: string;
    name: string;
    type: string;
    pattern: string;
    decision: string;
    description?: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
    expiresAt?: string;
    scope?: string;
    priority: number;
  }>;
  pendingApprovals: Array<{
    id: string;
    request: {
      id: string;
      tool: string;
      arguments: Record<string, unknown>;
      description: string;
      timestamp: string;
      context?: {
        cwd?: string;
        file?: string;
        line?: number;
      };
    };
    status: string;
    requestedAt: string;
    decidedAt?: string;
    autoExpireAt?: string;
  }>;
  history: PermissionDecisionRecord[];
}

export class FilePermissionStorage implements PermissionStorage {
  private basePath: string;
  private settingsFile: string;
  private pendingFile: string;
  private historyFile: string;

  constructor(basePath?: string) {
    this.basePath = basePath || join(process.cwd(), '.mroute');
    this.settingsFile = join(this.basePath, 'permissions.json');
    this.pendingFile = join(this.basePath, 'pending-approvals.json');
    this.historyFile = join(this.basePath, 'permission-history.json');
  }

  private async ensureDir(): Promise<void> {
    try {
      await access(this.basePath);
    } catch {
      await mkdir(this.basePath, { recursive: true });
    }
  }

  private async readJson<T>(file: string, defaultValue: T): Promise<T> {
    try {
      const content = await readFile(file, 'utf-8');
      return JSON.parse(content) as T;
    } catch {
      return defaultValue;
    }
  }

  private async writeJson(file: string, data: unknown): Promise<void> {
    await this.ensureDir();
    await writeFile(file, JSON.stringify(data, null, 2), 'utf-8');
  }

  async getSettings(): Promise<PermissionSettings> {
    const stored = await this.readJson<StoredSettings>(this.settingsFile, {
      currentMode: 'default',
      rules: [],
      pendingApprovals: [],
      history: [],
    });

    return {
      currentMode: stored.currentMode as PermissionSettings['currentMode'],
      rules: stored.rules.map(r => ({
        ...r,
        type: r.type as PermissionSettings['rules'][0]['type'],
        decision: r.decision as PermissionSettings['rules'][0]['decision'],
        scope: r.scope as PermissionSettings['rules'][0]['scope'] | undefined,
      })),
      pendingApprovals: stored.pendingApprovals.map(a => ({
        ...a,
        status: a.status as PendingApproval['status'],
      })),
      sessionApprovals: new Map(),
      history: stored.history,
    };
  }

  async saveSettings(settings: PermissionSettings): Promise<void> {
    const stored: StoredSettings = {
      currentMode: settings.currentMode,
      rules: settings.rules,
      pendingApprovals: settings.pendingApprovals,
      history: settings.history,
    };
    await this.writeJson(this.settingsFile, stored);
  }

  async addPendingApproval(approval: PendingApproval): Promise<void> {
    const approvals = await this.readJson<PendingApproval[]>(this.pendingFile, []);
    approvals.push(approval);
    await this.writeJson(this.pendingFile, approvals);
  }

  async updatePendingApproval(id: string, status: 'approved' | 'denied'): Promise<void> {
    const approvals = await this.readJson<PendingApproval[]>(this.pendingFile, []);
    const approval = approvals.find(a => a.id === id);
    if (approval) {
      approval.status = status;
      approval.decidedAt = new Date().toISOString();
    }
    await this.writeJson(this.pendingFile, approvals);
  }

  async removePendingApproval(id: string): Promise<void> {
    const approvals = await this.readJson<PendingApproval[]>(this.pendingFile, []);
    const index = approvals.findIndex(a => a.id === id);
    if (index > -1) {
      approvals.splice(index, 1);
    }
    await this.writeJson(this.pendingFile, approvals);
  }

  async clearPendingApprovals(): Promise<void> {
    await this.writeJson(this.pendingFile, []);
  }

  async addDecisionRecord(record: PermissionDecisionRecord): Promise<void> {
    const history = await this.readJson<PermissionDecisionRecord[]>(this.historyFile, []);
    history.push(record);
    // Keep only last 1000 records
    if (history.length > 1000) {
      history.splice(0, history.length - 1000);
    }
    await this.writeJson(this.historyFile, history);
  }
}

/**
 * In-memory permission storage for testing or ephemeral sessions
 */
export class MemoryPermissionStorage implements PermissionStorage {
  private settings: PermissionSettings;
  private pendingApprovals: PendingApproval[] = [];
  private history: PermissionDecisionRecord[] = [];

  constructor() {
    this.settings = {
      currentMode: 'default',
      rules: [],
      pendingApprovals: [],
      sessionApprovals: new Map(),
      history: [],
    };
  }

  async getSettings(): Promise<PermissionSettings> {
    return {
      ...this.settings,
      rules: [...this.settings.rules],
      pendingApprovals: [...this.pendingApprovals],
      sessionApprovals: new Map(this.settings.sessionApprovals),
      history: [...this.history],
    };
  }

  async saveSettings(settings: PermissionSettings): Promise<void> {
    this.settings = { ...settings };
  }

  async addPendingApproval(approval: PendingApproval): Promise<void> {
    this.pendingApprovals.push(approval);
  }

  async updatePendingApproval(id: string, status: 'approved' | 'denied'): Promise<void> {
    const approval = this.pendingApprovals.find(a => a.id === id);
    if (approval) {
      approval.status = status;
      approval.decidedAt = new Date().toISOString();
    }
  }

  async removePendingApproval(id: string): Promise<void> {
    const index = this.pendingApprovals.findIndex(a => a.id === id);
    if (index > -1) {
      this.pendingApprovals.splice(index, 1);
    }
  }

  async clearPendingApprovals(): Promise<void> {
    this.pendingApprovals = [];
  }

  async addDecisionRecord(record: PermissionDecisionRecord): Promise<void> {
    this.history.push(record);
    if (this.history.length > 1000) {
      this.history = this.history.slice(-500);
    }
  }
}
