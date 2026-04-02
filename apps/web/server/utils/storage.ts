/**
 * Persistent Storage for mRoute Dashboard Data
 * Stores activity, workflows, system metrics, and provider configs in ~/.mroute/data/
 */

import { mkdir, readFile, writeFile, readdir, unlink, stat, access } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

const DATA_DIR = join(homedir(), '.mroute', 'data');

// ===== Types =====

export interface ActivityEntry {
  id: string;
  timestamp: string;
  type: 'chat' | 'workflow' | 'provider' | 'system' | 'tool' | 'error';
  title: string;
  description?: string;
  provider?: string;
  model?: string;
  duration?: number;
  tokens?: number;
  cost?: number;
  status: 'success' | 'error' | 'pending' | 'cancelled';
  metadata?: Record<string, unknown>;
}

export interface SystemStatus {
  timestamp: string;
  healthy: boolean;
  checks: {
    database: { healthy: boolean; latency: number; error?: string };
    api: { healthy: boolean; latency: number; error?: string };
    cli: { healthy: boolean; version?: string; error?: string };
  };
  resources: {
    cpu: { usage: number; cores: number };
    memory: { used: number; total: number; percentage: number };
    disk: { used: number; total: number; percentage: number };
  };
  providers: ProviderHealth[];
}

export interface ProviderHealth {
  name: string;
  healthy: boolean;
  latency?: number;
  error?: string;
  lastChecked: string;
  modelsAvailable?: number;
}

export interface StoredProviderConfig {
  id: string;
  name: string;
  displayName: string;
  enabled: boolean;
  apiKey?: string;
  apiUrl?: string;
  model?: string;
  connectionMode?: 'api' | 'cli' | 'hybrid';
  customApiProvider?: string;
  capabilities: {
    supportsStreaming: boolean;
    supportsToolCalling: boolean;
    supportsVision: boolean;
    supportsAudio: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface StoredModelInfo {
  id: string;
  modelId: string;
  provider: string;
  name: string;
  description: string;
  contextLength: number;
  maxOutputTokens: number;
  supportedFeatures: string[];
  pricing?: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  };
  metadata?: Record<string, unknown>;
  lastUpdated: string;
  isFavorite?: boolean;
  isDefault?: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  steps: WorkflowStep[];
  triggers?: WorkflowTrigger[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'llm' | 'tool' | 'condition' | 'delay' | 'webhook';
  config: Record<string, unknown>;
  dependsOn?: string[];
}

export interface WorkflowTrigger {
  type: 'schedule' | 'event' | 'webhook' | 'manual';
  config: Record<string, unknown>;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: string;
  completedAt?: string;
  triggeredBy: string;
  inputs: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  stepResults?: WorkflowStepResult[];
  error?: string;
}

export interface WorkflowStepResult {
  stepId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  completedAt?: string;
  output?: unknown;
  error?: string;
}

// ===== Storage Class =====

export class DashboardStorage {
  private dataDir: string;
  private initialized = false;

  constructor(dataDir: string = DATA_DIR) {
    this.dataDir = dataDir;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    await mkdir(this.dataDir, { recursive: true });
    await mkdir(join(this.dataDir, 'activity'), { recursive: true });
    await mkdir(join(this.dataDir, 'providers'), { recursive: true });
    await mkdir(join(this.dataDir, 'workflows'), { recursive: true });
    await mkdir(join(this.dataDir, 'workflow-runs'), { recursive: true });
    await mkdir(join(this.dataDir, 'models'), { recursive: true });
    this.initialized = true;
  }

  private getPath(type: string, id: string): string {
    return join(this.dataDir, type, `${id}.json`);
  }

  private async readJson<T>(type: string, id: string): Promise<T | null> {
    try {
      const content = await readFile(this.getPath(type, id), 'utf-8');
      return JSON.parse(content) as T;
    } catch {
      return null;
    }
  }

  private async writeJson<T>(type: string, id: string, data: T): Promise<void> {
    await this.initialize();
    await writeFile(this.getPath(type, id), JSON.stringify(data, null, 2), 'utf-8');
  }

  private async listJson<T>(type: string, limit?: number, offset?: number): Promise<T[]> {
    await this.initialize();
    try {
      const files = await readdir(join(this.dataDir, type));
      const jsonFiles = files.filter(f => f.endsWith('.json'));

      let items: T[] = [];
      for (const file of jsonFiles) {
        try {
          const content = await readFile(join(this.dataDir, type, file), 'utf-8');
          items.push(JSON.parse(content) as T);
        } catch {
          // Skip corrupted files
        }
      }

      // Sort by timestamp (newest first)
      items.sort((a: T, b: T) => {
        const aTime = (a as { timestamp?: string; createdAt?: string; startedAt?: string }).timestamp
          || (a as { timestamp?: string; createdAt?: string; startedAt?: string }).createdAt
          || (a as { timestamp?: string; createdAt?: string; startedAt?: string }).startedAt
          || '';
        const bTime = (b as { timestamp?: string; createdAt?: string; startedAt?: string }).timestamp
          || (b as { timestamp?: string; createdAt?: string; startedAt?: string }).createdAt
          || (b as { timestamp?: string; createdAt?: string; startedAt?: string }).startedAt
          || '';
        return new Date(bTime).getTime() - new Date(aTime).getTime();
      });

      const start = offset ?? 0;
      const end = limit ? start + limit : items.length;
      return items.slice(start, end);
    } catch {
      return [];
    }
  }

  // ===== Activity Methods =====

  async logActivity(entry: Omit<ActivityEntry, 'id' | 'timestamp'>): Promise<ActivityEntry> {
    const activity: ActivityEntry = {
      ...entry,
      id: randomUUID(),
      timestamp: new Date().toISOString(),
    };
    await this.writeJson('activity', activity.id, activity);
    return activity;
  }

  async getRecentActivity(limit = 50, type?: string): Promise<ActivityEntry[]> {
    let activities = await this.listJson<ActivityEntry>('activity', limit * 2); // Get extra for filtering
    if (type) {
      activities = activities.filter(a => a.type === type);
    }
    return activities.slice(0, limit);
  }

  async getActivityById(id: string): Promise<ActivityEntry | null> {
    return this.readJson<ActivityEntry>('activity', id);
  }

  async deleteActivity(id: string): Promise<boolean> {
    try {
      await unlink(this.getPath('activity', id));
      return true;
    } catch {
      return false;
    }
  }

  // ===== Provider Config Methods =====

  async saveProviderConfig(config: Omit<StoredProviderConfig, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<StoredProviderConfig> {
    const now = new Date().toISOString();
    const existing = config.id ? await this.getProviderConfig(config.id) : null;

    const stored: StoredProviderConfig = {
      ...config,
      id: config.id || randomUUID(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await this.writeJson('providers', stored.id, stored);
    return stored;
  }

  async getProviderConfig(id: string): Promise<StoredProviderConfig | null> {
    return this.readJson<StoredProviderConfig>('providers', id);
  }

  async getProviderConfigByName(name: string): Promise<StoredProviderConfig | null> {
    const configs = await this.listProviderConfigs();
    return configs.find(c => c.name === name) || null;
  }

  async listProviderConfigs(): Promise<StoredProviderConfig[]> {
    return this.listJson<StoredProviderConfig>('providers');
  }

  async deleteProviderConfig(id: string): Promise<boolean> {
    try {
      await unlink(this.getPath('providers', id));
      return true;
    } catch {
      return false;
    }
  }

  // ===== Model Cache Methods =====

  async saveModelCache(models: StoredModelInfo[]): Promise<void> {
    const now = new Date().toISOString();
    for (const model of models) {
      const existing = await this.getModelCache(model.provider, model.modelId);
      const stored: StoredModelInfo = {
        ...model,
        id: `${model.provider}/${model.modelId}`,
        lastUpdated: now,
        isFavorite: existing?.isFavorite ?? false,
        isDefault: existing?.isDefault ?? false,
      };
      await this.writeJson('models', stored.id, stored);
    }
  }

  async getModelCache(provider: string, modelId: string): Promise<StoredModelInfo | null> {
    return this.readJson<StoredModelInfo>('models', `${provider}/${modelId}`);
  }

  async listModelCache(provider?: string): Promise<StoredModelInfo[]> {
    const models = await this.listJson<StoredModelInfo>('models');
    if (provider) {
      return models.filter(m => m.provider === provider);
    }
    return models;
  }

  async clearModelCache(provider?: string): Promise<void> {
    if (provider) {
      const models = await this.listModelCache(provider);
      for (const model of models) {
        await this.deleteModelCache(model.provider, model.modelId);
      }
    } else {
      const models = await this.listModelCache();
      for (const model of models) {
        await this.deleteModelCache(model.provider, model.modelId);
      }
    }
  }

  async deleteModelCache(provider: string, modelId: string): Promise<boolean> {
    try {
      await unlink(this.getPath('models', `${provider}/${modelId}`));
      return true;
    } catch {
      return false;
    }
  }

  async setFavoriteModel(provider: string, modelId: string, isFavorite: boolean): Promise<void> {
    const existing = await this.getModelCache(provider, modelId);
    if (existing) {
      existing.isFavorite = isFavorite;
      await this.writeJson('models', `${provider}/${modelId}`, existing);
    }
  }

  async setDefaultModel(provider: string, modelId: string): Promise<void> {
    // Clear previous default for this provider
    const models = await this.listModelCache(provider);
    for (const model of models) {
      if (model.isDefault) {
        model.isDefault = false;
        await this.writeJson('models', `${provider}/${model.modelId}`, model);
      }
    }
    // Set new default
    const existing = await this.getModelCache(provider, modelId);
    if (existing) {
      existing.isDefault = true;
      await this.writeJson('models', `${provider}/${modelId}`, existing);
    }
  }

  async getDefaultModel(provider: string): Promise<StoredModelInfo | null> {
    const models = await this.listModelCache(provider);
    return models.find(m => m.isDefault) || models[0] || null;
  }

  async getLastModelUpdate(provider: string): Promise<string | null> {
    const models = await this.listModelCache(provider);
    if (models.length === 0) return null;
    return models.reduce((latest, m) =>
      new Date(m.lastUpdated) > new Date(latest) ? m.lastUpdated : latest,
      models[0].lastUpdated
    );
  }

  // ===== Workflow Methods =====

  async saveWorkflow(workflow: Omit<WorkflowDefinition, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<WorkflowDefinition> {
    const now = new Date().toISOString();
    const existing = workflow.id ? await this.getWorkflow(workflow.id) : null;

    const stored: WorkflowDefinition = {
      ...workflow,
      id: workflow.id || randomUUID(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await this.writeJson('workflows', stored.id, stored);
    return stored;
  }

  async getWorkflow(id: string): Promise<WorkflowDefinition | null> {
    return this.readJson<WorkflowDefinition>('workflows', id);
  }

  async listWorkflows(): Promise<WorkflowDefinition[]> {
    return this.listJson<WorkflowDefinition>('workflows');
  }

  async deleteWorkflow(id: string): Promise<boolean> {
    try {
      await unlink(this.getPath('workflows', id));
      // Also delete runs
      const runs = await this.getWorkflowRuns(id);
      for (const run of runs) {
        await this.deleteWorkflowRun(run.id);
      }
      return true;
    } catch {
      return false;
    }
  }

  // ===== Workflow Run Methods =====

  async createWorkflowRun(run: Omit<WorkflowRun, 'id' | 'startedAt'>): Promise<WorkflowRun> {
    const stored: WorkflowRun = {
      ...run,
      id: randomUUID(),
      startedAt: new Date().toISOString(),
    };
    await this.writeJson('workflow-runs', stored.id, stored);
    return stored;
  }

  async updateWorkflowRun(id: string, updates: Partial<WorkflowRun>): Promise<WorkflowRun | null> {
    const existing = await this.getWorkflowRun(id);
    if (!existing) return null;

    const updated: WorkflowRun = { ...existing, ...updates };
    await this.writeJson('workflow-runs', id, updated);
    return updated;
  }

  async getWorkflowRun(id: string): Promise<WorkflowRun | null> {
    return this.readJson<WorkflowRun>('workflow-runs', id);
  }

  async getWorkflowRuns(workflowId: string, limit = 50): Promise<WorkflowRun[]> {
    const runs = await this.listJson<WorkflowRun>('workflow-runs', limit * 2);
    const filtered = runs.filter(r => r.workflowId === workflowId);
    return filtered.slice(0, limit);
  }

  async getAllWorkflowRuns(limit = 50): Promise<WorkflowRun[]> {
    return this.listJson<WorkflowRun>('workflow-runs', limit);
  }

  async deleteWorkflowRun(id: string): Promise<boolean> {
    try {
      await unlink(this.getPath('workflow-runs', id));
      return true;
    } catch {
      return false;
    }
  }

  // ===== System Status Cache =====

  async saveSystemStatus(status: SystemStatus): Promise<void> {
    await this.writeJson('', 'system-status', status);
  }

  async getSystemStatus(): Promise<SystemStatus | null> {
    return this.readJson<SystemStatus>('', 'system-status');
  }
}

// ===== Singleton Instance =====

let globalStorage: DashboardStorage | null = null;

export async function getDashboardStorage(): Promise<DashboardStorage> {
  if (!globalStorage) {
    globalStorage = new DashboardStorage();
    await globalStorage.initialize();
  }
  return globalStorage;
}

export function resetDashboardStorage(): void {
  globalStorage = null;
}
