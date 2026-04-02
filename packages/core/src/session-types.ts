/**
 * Session management types for mRoute
 * Supports persistent chat sessions with forking, resuming, and export
 */

import type { LLMMessage, LLMProvider, LLMModel, LLMResponse } from "./types.js";

// ===== SESSION TYPES =====

export interface SessionMessage {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  timestamp: Date;
  metadata?: {
    model?: string;
    provider?: LLMProvider;
    latency?: number;
    tokens?: { prompt: number; completion: number; total: number };
    cost?: { total: number; currency: string };
    finishReason?: string;
  };
  // For tool calls
  toolCalls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  toolCallId?: string;
}

export interface Session {
  id: string;
  title: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
  messages: SessionMessage[];
  metadata: SessionMetadata;
  parentId?: string; // For forked sessions
  forkCount: number;
  isArchived: boolean;
  tags: string[];
}

export interface SessionMetadata {
  provider?: LLMProvider;
  model?: LLMModel;
  temperature?: number;
  maxTokens?: number;
  totalCost: number;
  totalTokens: number;
  messageCount: number;
  customFields?: Record<string, unknown>;
}

export interface SessionCreateRequest {
  title?: string;
  description?: string;
  provider?: LLMProvider;
  model?: LLMModel;
  temperature?: number;
  maxTokens?: number;
  initialMessages?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface SessionUpdateRequest {
  title?: string;
  description?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

export interface SessionForkRequest {
  title?: string;
  description?: string;
  includeMessages?: number; // Number of recent messages to include (-1 for all)
  newProvider?: LLMProvider;
  newModel?: LLMModel;
}

export interface SessionListFilters {
  archived?: boolean;
  provider?: LLMProvider;
  model?: string;
  tags?: string[];
  search?: string;
  startDate?: Date;
  endDate?: Date;
  sortBy?: "created" | "updated" | "title" | "cost";
  sortOrder?: "asc" | "desc";
}

export interface SessionListResult {
  sessions: SessionSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SessionSummary {
  id: string;
  title: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
  messageCount: number;
  totalCost: number;
  provider?: LLMProvider;
  model?: string;
  isFork: boolean;
  parentId?: string;
  tags: string[];
  isArchived: boolean;
}

export interface SessionExportFormat {
  format: "json" | "markdown" | "html" | "txt";
  includeMetadata?: boolean;
  includeCosts?: boolean;
  dateRange?: { from?: Date; to?: Date };
}

export interface SessionExportResult {
  content: string;
  filename: string;
  mimeType: string;
}

export interface CloudSyncStatus {
  enabled: boolean;
  lastSyncedAt?: Date;
  syncInProgress: boolean;
  error?: string;
  pendingChanges: number;
}

// ===== SESSION EVENTS =====

export type SessionEventType =
  | "session:created"
  | "session:updated"
  | "session:deleted"
  | "session:forked"
  | "session:resumed"
  | "session:archived"
  | "session:message_added"
  | "session:synced"
  | "session:sync_failed";

export interface SessionEvent {
  type: SessionEventType;
  sessionId: string;
  timestamp: Date;
  data?: unknown;
}

// ===== SESSION STORAGE INTERFACE =====

export interface ISessionStorage {
  // CRUD operations
  create(session: Session): Promise<Session>;
  read(id: string): Promise<Session | undefined>;
  update(id: string, updates: Partial<Session>): Promise<Session>;
  delete(id: string): Promise<boolean>;

  // Listing and filtering
  list(filters?: SessionListFilters): Promise<SessionListResult>;
  listForks(parentId: string): Promise<SessionSummary[]>;

  // Message operations
  addMessage(sessionId: string, message: SessionMessage): Promise<SessionMessage>;
  updateMessage(sessionId: string, messageId: string, updates: Partial<SessionMessage>): Promise<SessionMessage>;
  deleteMessage(sessionId: string, messageId: string): Promise<boolean>;

  // Forking
  fork(sourceId: string, newSession: Session): Promise<Session>;

  // Cloud sync
  getSyncStatus(): Promise<CloudSyncStatus>;
  syncToCloud?(sessionIds?: string[]): Promise<void>;
  syncFromCloud?(): Promise<void>;

  // Export/Import
  exportSession(id: string, format: SessionExportFormat): Promise<SessionExportResult>;
  importSession(data: string, format: "json" | "markdown" | "txt"): Promise<Session>;

  // Cleanup
  close(): Promise<void>;
}

// ===== SESSION MANAGER OPTIONS =====

export interface SessionManagerOptions {
  storage: ISessionStorage;
  defaultProvider?: LLMProvider;
  defaultModel?: LLMModel;
  maxSessions?: number;
  autoArchiveAfterDays?: number;
  enableCloudSync?: boolean;
}
