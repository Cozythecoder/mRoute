/**
 * Memory System - Core types and interfaces for mRoute memory management
 * Supports session memories, durable memories, and team memory sync
 */

export type MemoryType = 'user' | 'feedback' | 'project' | 'reference' | 'auto' | 'manual';
export type MemorySource = 'session' | 'durable' | 'team';
export type MemoryStatus = 'active' | 'archived' | 'promoted' | 'synced';

export interface Memory {
  id: string;
  content: string;
  type: MemoryType;
  source: MemorySource;
  status: MemoryStatus;
  projectPath: string;
  sessionId?: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  metadata?: Record<string, unknown>;
}

export interface MemorySearchResult {
  memory: Memory;
  score: number;
  highlights?: string[];
}

export interface MemoryExtraction {
  content: string;
  type: MemoryType;
  confidence: number;
  reasoning: string;
  tags: string[];
}

export interface TeamMemorySync {
  lastSyncAt: Date;
  syncStatus: 'idle' | 'syncing' | 'error';
  pendingPulls: number;
  pendingPushes: number;
  conflicts: number;
}

export interface MagicDocUpdate {
  section: string;
  content: string;
  memories: string[];
  appliedAt: Date;
}

export interface MemoryFilter {
  types?: MemoryType[];
  sources?: MemorySource[];
  status?: MemoryStatus[];
  tags?: string[];
  sessionId?: string;
  searchQuery?: string;
  limit?: number;
  offset?: number;
}

export interface MemoryStorage {
  save(memory: Memory): Promise<void>;
  get(id: string): Promise<Memory | undefined>;
  list(filter?: MemoryFilter): Promise<Memory[]>;
  search(query: string, filter?: MemoryFilter): Promise<MemorySearchResult[]>;
  delete(id: string): Promise<void>;
  update(id: string, updates: Partial<Memory>): Promise<Memory | undefined>;
}

export interface SessionMemoryConfig {
  maxMemories: number;
  autoExtract: boolean;
  extractThreshold: number;
  persistPath: string;
}

export interface DurableMemoryConfig {
  magicDocPath: string;
  autoUpdateMagicDoc: boolean;
  extractionModel: string;
  minConfidence: number;
}

export interface TeamMemoryConfig {
  remoteUrl?: string;
  syncInterval: number;
  autoSync: boolean;
  conflictResolution: 'local' | 'remote' | 'merge';
}
