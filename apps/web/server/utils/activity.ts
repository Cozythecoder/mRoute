/**
 * Activity Tracking Utility - Server-side
 * Stores every action in a JSONL file with metadata
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir, hostname, userInfo } from 'node:os';
import { createHash } from 'node:crypto';

// =============================================================================
// Types
// =============================================================================

export type ActivityType =
  | 'workflow_run'
  | 'agent_spawn'
  | 'agent_complete'
  | 'agent_error'
  | 'agent_kill'
  | 'provider_connect'
  | 'provider_disconnect'
  | 'provider_error'
  | 'file_edit'
  | 'file_write'
  | 'file_approve'
  | 'chat_message'
  | 'tool_call'
  | 'tool_result'
  | 'command_execute'
  | 'bridge_start'
  | 'bridge_stop'
  | 'skill_execute'
  | 'memory_extract'
  | 'memory_promote'
  | 'permission_request'
  | 'permission_decision'
  | 'pr_review'
  | 'pr_comment';

export type ActivityStatus = 'pending' | 'running' | 'success' | 'error' | 'cancelled';

export interface ActivityMetadata {
  // Common fields
  duration?: number;
  error?: string;
  result?: string;
  output?: string;

  // Workflow specific
  workflowId?: string;
  workflowName?: string;
  stepCount?: number;

  // Agent specific
  agentId?: string;
  agentName?: string;
  agentType?: string;
  prompt?: string;
  pid?: number;
  exitCode?: number;

  // Provider specific
  providerName?: string;
  providerUrl?: string;
  modelCount?: number;

  // File specific
  filePath?: string;
  fileHash?: string;
  changeType?: 'create' | 'modify' | 'delete';
  linesChanged?: number;

  // Chat specific
  messageId?: string;
  model?: string;
  tokenCount?: number;
  provider?: string;

  // Tool specific
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;

  // Command specific
  command?: string;
  workingDir?: string;

  // Bridge specific
  sessionId?: string;
  deviceInfo?: string;

  // Skill specific
  skillName?: string;
  skillParams?: Record<string, unknown>;

  // Memory specific
  memoryId?: string;
  memoryContent?: string;
  memoryType?: 'project' | 'team';

  // Permission specific
  permissionId?: string;
  permissionType?: string;
  decision?: 'approved' | 'denied';
  decidedBy?: string;

  // PR specific
  prNumber?: number;
  prUrl?: string;
  reviewStatus?: string;

  // System
  cpuPercent?: number;
  memoryPercent?: number;
}

export interface SystemActivity {
  id: string;
  timestamp: number;
  type: ActivityType;
  status: ActivityStatus;
  user: string;
  hostname: string;
  projectRoot?: string;
  sessionId: string;
  message: string;
  metadata?: ActivityMetadata;
}

export interface ActivityQuery {
  projectRoot?: string;
  types?: ActivityType[];
  status?: ActivityStatus;
  limit?: number;
  before?: number;
  after?: number;
  agentId?: string;
  providerName?: string;
  sessionId?: string;
}

export interface ActivityStats {
  total: number;
  byType: Record<ActivityType, number>;
  byStatus: Record<ActivityStatus, number>;
  last24Hours: number;
  last7Days: number;
}

// =============================================================================
// Activity Store
// =============================================================================

export class ActivityStore {
  private activityPath: string;
  private writeQueue: SystemActivity[] = [];
  private writeTimeout: ReturnType<typeof setTimeout> | null = null;
  private flushing: boolean = false;

  constructor(dataDir: string = join(homedir(), '.claude', 'activity')) {
    this.activityPath = join(dataDir, 'activity.jsonl');
    this.ensureDir();
  }

  private ensureDir(): void {
    const dir = dirname(this.activityPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  private generateId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}-${process.hrtime.bigint().toString(36).slice(-4)}`;
  }

  private getSessionId(): string {
    // Use process-specific session ID that persists for the server lifetime
    const sessionFile = join(dirname(this.activityPath), '.session');
    if (existsSync(sessionFile)) {
      try {
        return readFileSync(sessionFile, 'utf-8').trim();
      } catch {
        // Fall through to create new
      }
    }
    const sessionId = this.generateId();
    try {
      writeFileSync(sessionFile, sessionId, 'utf-8');
    } catch {
      // Ignore write errors
    }
    return sessionId;
  }

  /**
   * Add a new activity entry
   */
  add(
    type: ActivityType,
    status: ActivityStatus,
    message: string,
    metadata?: ActivityMetadata,
    options?: { projectRoot?: string }
  ): SystemActivity {
    const activity: SystemActivity = {
      id: this.generateId(),
      timestamp: Date.now(),
      type,
      status,
      user: userInfo().username || 'unknown',
      hostname: hostname(),
      projectRoot: options?.projectRoot,
      sessionId: this.getSessionId(),
      message,
      metadata,
    };

    // Queue for batch writing
    this.writeQueue.push(activity);
    this.scheduleFlush();

    return activity;
  }

  /**
   * Update an existing activity's status
   */
  update(id: string, updates: Partial<Pick<SystemActivity, 'status' | 'message' | 'metadata'>>): SystemActivity | null {
    // Read all entries, find and update
    const entries = this.readEntries();
    const index = entries.findIndex(e => e.id === id);

    if (index === -1) {
      return null;
    }

    const updated = {
      ...entries[index]!,
      ...updates,
      metadata: {
        ...entries[index]!.metadata,
        ...updates.metadata,
      },
    };

    entries[index] = updated;

    // Write back all entries
    try {
      const lines = entries.map(e => JSON.stringify(e)).join('\n') + '\n';
      writeFileSync(this.activityPath, lines, 'utf-8');
    } catch (error) {
      console.error('[ActivityStore] Failed to update activity:', error);
      return null;
    }

    return updated;
  }

  private scheduleFlush(): void {
    if (this.flushing || this.writeTimeout) {
      return;
    }

    this.writeTimeout = setTimeout(() => {
      this.flush();
    }, 100); // Batch writes within 100ms
  }

  private flush(): void {
    if (this.flushing || this.writeQueue.length === 0) {
      this.writeTimeout = null;
      return;
    }

    this.flushing = true;
    const batch = this.writeQueue.splice(0, this.writeQueue.length);

    try {
      const lines = batch.map(a => JSON.stringify(a)).join('\n') + '\n';
      appendFileSync(this.activityPath, lines, 'utf-8');
    } catch (error) {
      console.error('[ActivityStore] Failed to flush activities:', error);
      // Put back failed items
      this.writeQueue.unshift(...batch);
    } finally {
      this.flushing = false;
      this.writeTimeout = null;

      // If more items queued, schedule another flush
      if (this.writeQueue.length > 0) {
        this.scheduleFlush();
      }
    }
  }

  private readEntries(): SystemActivity[] {
    if (!existsSync(this.activityPath)) {
      return [];
    }

    try {
      const content = readFileSync(this.activityPath, 'utf-8');
      return content
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
          try {
            return JSON.parse(line) as SystemActivity;
          } catch {
            return null;
          }
        })
        .filter((a): a is SystemActivity => a !== null);
    } catch {
      return [];
    }
  }

  /**
   * Query activities with filters
   */
  query(options: ActivityQuery = {}): SystemActivity[] {
    let entries = this.readEntries();

    // Apply filters
    if (options.projectRoot) {
      entries = entries.filter(e => e.projectRoot === options.projectRoot);
    }

    if (options.types && options.types.length > 0) {
      entries = entries.filter(e => options.types!.includes(e.type));
    }

    if (options.status) {
      entries = entries.filter(e => e.status === options.status);
    }

    if (options.after) {
      entries = entries.filter(e => e.timestamp >= options.after!);
    }

    if (options.before) {
      entries = entries.filter(e => e.timestamp <= options.before!);
    }

    if (options.agentId) {
      entries = entries.filter(e => e.metadata?.agentId === options.agentId);
    }

    if (options.providerName) {
      entries = entries.filter(e => e.metadata?.providerName === options.providerName);
    }

    if (options.sessionId) {
      entries = entries.filter(e => e.sessionId === options.sessionId);
    }

    // Sort by timestamp descending
    entries.sort((a, b) => b.timestamp - a.timestamp);

    // Apply limit
    if (options.limit && options.limit > 0) {
      entries = entries.slice(0, options.limit);
    }

    return entries;
  }

  /**
   * Get recent activities for display
   */
  getRecent(limit: number = 20, types?: ActivityType[]): SystemActivity[] {
    return this.query({ limit, types });
  }

  /**
   * Get activity statistics
   */
  getStats(timeRange?: { hours?: number; days?: number }): ActivityStats {
    const entries = this.readEntries();
    const now = Date.now();

    let filteredEntries = entries;
    if (timeRange?.hours) {
      const cutoff = now - timeRange.hours * 60 * 60 * 1000;
      filteredEntries = entries.filter(e => e.timestamp >= cutoff);
    } else if (timeRange?.days) {
      const cutoff = now - timeRange.days * 24 * 60 * 60 * 1000;
      filteredEntries = entries.filter(e => e.timestamp >= cutoff);
    }

    const byType: Partial<Record<ActivityType, number>> = {};
    const byStatus: Partial<Record<ActivityStatus, number>> = {};

    for (const entry of filteredEntries) {
      byType[entry.type] = (byType[entry.type] || 0) + 1;
      byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
    }

    const dayMs = 24 * 60 * 60 * 1000;
    const last24Hours = entries.filter(e => e.timestamp >= now - dayMs).length;
    const last7Days = entries.filter(e => e.timestamp >= now - 7 * dayMs).length;

    return {
      total: filteredEntries.length,
      byType: byType as Record<ActivityType, number>,
      byStatus: byStatus as Record<ActivityStatus, number>,
      last24Hours,
      last7Days,
    };
  }

  /**
   * Get a single activity by ID
   */
  getById(id: string): SystemActivity | null {
    const entries = this.readEntries();
    return entries.find(e => e.id === id) || null;
  }

  /**
   * Get activities for a specific agent
   */
  getAgentActivities(agentId: string, limit?: number): SystemActivity[] {
    return this.query({ agentId, limit });
  }

  /**
   * Get activities for a specific provider
   */
  getProviderActivities(providerName: string, limit?: number): SystemActivity[] {
    return this.query({ providerName, limit });
  }

  /**
   * Clear all activities (use with caution)
   */
  clear(): void {
    try {
      writeFileSync(this.activityPath, '', 'utf-8');
    } catch (error) {
      console.error('[ActivityStore] Failed to clear activities:', error);
    }
  }
}

// =============================================================================
// Global Instance
// =============================================================================

let globalActivityStore: ActivityStore | null = null;

export function getActivityStore(): ActivityStore {
  if (!globalActivityStore) {
    globalActivityStore = new ActivityStore();
  }
  return globalActivityStore;
}

export function createActivityStore(dataDir?: string): ActivityStore {
  return new ActivityStore(dataDir);
}

// Type alias for backward compatibility
export type Activity = SystemActivity;
