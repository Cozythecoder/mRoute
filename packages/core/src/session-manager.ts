/**
 * Session Manager - Core implementation for session management
 */

import { EventEmitter } from "node:events";
import type {
  Session,
  SessionMessage,
  SessionCreateRequest,
  SessionUpdateRequest,
  SessionForkRequest,
  SessionListFilters,
  SessionListResult,
  SessionSummary,
  SessionExportFormat,
  SessionExportResult,
  CloudSyncStatus,
  ISessionStorage,
  SessionManagerOptions,
  SessionEvent,
} from "./session-types.js";
import type { LLMResponse } from "./types.js";

export class SessionManager extends EventEmitter {
  private storage: ISessionStorage;
  private options: Required<SessionManagerOptions>;

  constructor(options: SessionManagerOptions) {
    super();
    this.storage = options.storage;
    this.options = {
      storage: options.storage,
      defaultProvider: options.defaultProvider ?? "anthropic",
      defaultModel: options.defaultModel ?? "claude-3-5-sonnet-20241022",
      maxSessions: options.maxSessions ?? 1000,
      autoArchiveAfterDays: options.autoArchiveAfterDays ?? 30,
      enableCloudSync: options.enableCloudSync ?? false,
    };
  }

  // ===== SESSION CRUD =====

  async createSession(request: SessionCreateRequest): Promise<Session> {
    const now = new Date();
    const session: Session = {
      id: this.generateId(),
      title: request.title ?? `Session ${now.toLocaleString()}`,
      description: request.description,
      createdAt: now,
      updatedAt: now,
      messages: [],
      metadata: {
        provider: request.provider ?? this.options.defaultProvider,
        model: request.model ?? this.options.defaultModel,
        temperature: request.temperature ?? 0.7,
        maxTokens: request.maxTokens,
        totalCost: 0,
        totalTokens: 0,
        messageCount: 0,
        customFields: request.metadata,
      },
      forkCount: 0,
      isArchived: false,
      tags: request.tags ?? [],
    };

    // Add initial messages if provided
    if (request.initialMessages && request.initialMessages.length > 0) {
      for (const msg of request.initialMessages) {
        const sessionMessage: SessionMessage = {
          id: this.generateId(),
          role: msg.role,
          content: msg.content,
          timestamp: new Date(),
        };
        session.messages.push(sessionMessage);
      }
      session.metadata.messageCount = session.messages.length;
    }

    const created = await this.storage.create(session);
    this.emitEvent("session:created", created.id, { session: created });

    return created;
  }

  async getSession(id: string): Promise<Session | undefined> {
    return this.storage.read(id);
  }

  async updateSession(id: string, request: SessionUpdateRequest): Promise<Session> {
    const updates: Partial<Session> = {
      updatedAt: new Date(),
    };

    if (request.title !== undefined) updates.title = request.title;
    if (request.description !== undefined) updates.description = request.description;
    if (request.tags !== undefined) updates.tags = request.tags;
    if (request.metadata !== undefined) {
      const existing = await this.storage.read(id);
      updates.metadata = {
        totalCost: 0,
        totalTokens: 0,
        messageCount: 0,
        ...existing?.metadata,
        customFields: request.metadata,
      };
    }

    const updated = await this.storage.update(id, updates);
    this.emitEvent("session:updated", id, { updates: request });

    return updated;
  }

  async deleteSession(id: string): Promise<boolean> {
    const result = await this.storage.delete(id);
    if (result) {
      this.emitEvent("session:deleted", id, {});
    }
    return result;
  }

  async archiveSession(id: string): Promise<Session> {
    const updated = await this.storage.update(id, {
      isArchived: true,
      updatedAt: new Date(),
    });
    this.emitEvent("session:archived", id, { archived: true });
    return updated;
  }

  async unarchiveSession(id: string): Promise<Session> {
    const updated = await this.storage.update(id, {
      isArchived: false,
      updatedAt: new Date(),
    });
    this.emitEvent("session:archived", id, { archived: false });
    return updated;
  }

  // ===== SESSION LISTING =====

  async listSessions(filters?: SessionListFilters): Promise<SessionListResult> {
    return this.storage.list(filters);
  }

  async listForks(parentId: string): Promise<SessionSummary[]> {
    return this.storage.listForks(parentId);
  }

  // ===== MESSAGE OPERATIONS =====

  async addMessage(
    sessionId: string,
    role: SessionMessage["role"],
    content: string,
    metadata?: SessionMessage["metadata"]
  ): Promise<SessionMessage> {
    const message: SessionMessage = {
      id: this.generateId(),
      role,
      content,
      timestamp: new Date(),
      metadata,
    };

    const added = await this.storage.addMessage(sessionId, message);

    // Update session metadata
    const session = await this.storage.read(sessionId);
    if (session) {
      const newMessageCount = session.messages.length + 1;
      let newTotalTokens = session.metadata.totalTokens;
      let newTotalCost = session.metadata.totalCost;

      if (metadata?.tokens) {
        newTotalTokens += metadata.tokens.total;
      }
      if (metadata?.cost) {
        newTotalCost += metadata.cost.total;
      }

      await this.storage.update(sessionId, {
        updatedAt: new Date(),
        metadata: {
          ...session.metadata,
          messageCount: newMessageCount,
          totalTokens: newTotalTokens,
          totalCost: newTotalCost,
        },
      });
    }

    this.emitEvent("session:message_added", sessionId, { message: added });
    return added;
  }

  async addAssistantResponse(
    sessionId: string,
    response: LLMResponse,
    userMessage?: string
  ): Promise<{ userMessage?: SessionMessage; assistantMessage: SessionMessage }> {
    const result: { userMessage?: SessionMessage; assistantMessage: SessionMessage | undefined } = {
      assistantMessage: undefined,
    };

    // Add user message if provided
    if (userMessage) {
      result.userMessage = await this.addMessage(sessionId, "user", userMessage);
    }

    // Add assistant response
    const metadata: SessionMessage["metadata"] = {
      model: response.model,
      provider: response.provider,
      latency: response.latency,
      tokens: response.usage
        ? {
            prompt: response.usage.promptTokens,
            completion: response.usage.completionTokens,
            total: response.usage.totalTokens,
          }
        : undefined,
      cost: response.cost
        ? {
            total: response.cost.totalCost,
            currency: response.cost.currency,
          }
        : undefined,
      finishReason: response.finishReason,
    };

    const assistantMessage = await this.addMessage(
      sessionId,
      "assistant",
      response.content,
      metadata
    );

    result.assistantMessage = assistantMessage;

    return result as { userMessage?: SessionMessage; assistantMessage: SessionMessage };
  }

  async updateMessage(
    sessionId: string,
    messageId: string,
    updates: Partial<Omit<SessionMessage, "id" | "timestamp">>
  ): Promise<SessionMessage> {
    return this.storage.updateMessage(sessionId, messageId, updates);
  }

  async deleteMessage(sessionId: string, messageId: string): Promise<boolean> {
    return this.storage.deleteMessage(sessionId, messageId);
  }

  // ===== SESSION FORKING =====

  async forkSession(sourceId: string, request: SessionForkRequest): Promise<Session> {
    const source = await this.storage.read(sourceId);
    if (!source) {
      throw new Error(`Source session ${sourceId} not found`);
    }

    const now = new Date();

    // Determine which messages to include
    let messagesToInclude: SessionMessage[] = [];
    if (request.includeMessages === undefined || request.includeMessages === -1) {
      messagesToInclude = source.messages;
    } else if (request.includeMessages > 0) {
      messagesToInclude = source.messages.slice(-request.includeMessages);
    }

    // Create new session with forked messages
    const forkedSession: Session = {
      id: this.generateId(),
      title: request.title ?? `${source.title} (Fork)`,
      description: request.description ?? `Forked from ${source.title}`,
      createdAt: now,
      updatedAt: now,
      messages: messagesToInclude.map((m) => ({
        ...m,
        id: this.generateId(), // Generate new IDs for forked messages
        timestamp: new Date(m.timestamp), // Preserve original timestamp
      })),
      metadata: {
        provider: request.newProvider ?? source.metadata.provider ?? this.options.defaultProvider,
        model: request.newModel ?? source.metadata.model ?? this.options.defaultModel,
        temperature: source.metadata.temperature,
        maxTokens: source.metadata.maxTokens,
        totalCost: 0, // Reset cost for fork
        totalTokens: 0,
        messageCount: messagesToInclude.length,
      },
      parentId: sourceId,
      forkCount: 0,
      isArchived: false,
      tags: [...source.tags],
    };

    const created = await this.storage.fork(sourceId, forkedSession);

    // Update parent session fork count
    await this.storage.update(sourceId, {
      forkCount: source.forkCount + 1,
      updatedAt: now,
    });

    this.emitEvent("session:forked", created.id, { sourceId, session: created });
    return created;
  }

  // ===== SESSION RESUMPTION =====

  async resumeSession(id: string): Promise<Session> {
    const session = await this.storage.read(id);
    if (!session) {
      throw new Error(`Session ${id} not found`);
    }

    if (session.isArchived) {
      await this.unarchiveSession(id);
    }

    this.emitEvent("session:resumed", id, { session });
    return session;
  }

  // ===== EXPORT/IMPORT =====

  async exportSession(id: string, format: SessionExportFormat): Promise<SessionExportResult> {
    return this.storage.exportSession(id, format);
  }

  async importSession(data: string, format: "json" | "markdown" | "txt"): Promise<Session> {
    return this.storage.importSession(data, format);
  }

  // ===== CLOUD SYNC =====

  async getSyncStatus(): Promise<CloudSyncStatus> {
    return this.storage.getSyncStatus();
  }

  async syncToCloud(sessionIds?: string[]): Promise<void> {
    if (this.storage.syncToCloud) {
      await this.storage.syncToCloud(sessionIds);
      this.emitEvent("session:synced", "all", { sessionIds });
    }
  }

  async syncFromCloud(): Promise<void> {
    if (this.storage.syncFromCloud) {
      await this.storage.syncFromCloud();
      this.emitEvent("session:synced", "all", { direction: "fromCloud" });
    }
  }

  // ===== UTILITY =====

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  private emitEvent(type: SessionEvent["type"], sessionId: string, data: unknown): void {
    const event: SessionEvent = {
      type,
      sessionId,
      timestamp: new Date(),
      data,
    };
    this.emit(type, event);
    this.emit("session:change", event);
  }

  async close(): Promise<void> {
    this.removeAllListeners();
    await this.storage.close();
  }
}

// Export factory function
export function createSessionManager(options: SessionManagerOptions): SessionManager {
  return new SessionManager(options);
}
