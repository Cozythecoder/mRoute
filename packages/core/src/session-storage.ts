/**
 * File-based session storage implementation
 * Stores sessions as JSON files in a directory structure
 */

import { readFile, writeFile, mkdir, readdir, unlink, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type {
  Session,
  SessionMessage,
  SessionSummary,
  SessionListResult,
  SessionListFilters,
  SessionExportFormat,
  SessionExportResult,
  CloudSyncStatus,
  ISessionStorage,
} from "./session-types.js";

interface StorageManifest {
  version: string;
  lastUpdated: string;
  sessionCount: number;
  totalSize: number;
}

export class FileSessionStorage implements ISessionStorage {
  private baseDir: string;
  private manifest: StorageManifest;
  private manifestPath: string;
  private syncStatus: CloudSyncStatus;

  constructor(baseDir: string) {
    this.baseDir = baseDir;
    this.manifestPath = join(baseDir, "manifest.json");
    this.manifest = {
      version: "1.0",
      lastUpdated: new Date().toISOString(),
      sessionCount: 0,
      totalSize: 0,
    };
    this.syncStatus = {
      enabled: false,
      syncInProgress: false,
      pendingChanges: 0,
    };
  }

  async initialize(): Promise<void> {
    // Ensure base directory exists
    await mkdir(this.baseDir, { recursive: true });

    // Load or create manifest
    try {
      const manifestData = await readFile(this.manifestPath, "utf-8");
      this.manifest = JSON.parse(manifestData);
    } catch {
      // Manifest doesn't exist, will create on first save
      await this.saveManifest();
    }
  }

  /**
   * Static factory method to create and initialize a FileSessionStorage instance
   */
  static async create(baseDir: string): Promise<FileSessionStorage> {
    const storage = new FileSessionStorage(baseDir);
    await storage.initialize();
    return storage;
  }

  // ===== CRUD OPERATIONS =====

  async create(session: Session): Promise<Session> {
    const sessionPath = this.getSessionPath(session.id);
    await writeFile(sessionPath, JSON.stringify(session, null, 2), "utf-8");

    this.manifest.sessionCount++;
    this.manifest.lastUpdated = new Date().toISOString();
    await this.saveManifest();

    return session;
  }

  async read(id: string): Promise<Session | undefined> {
    try {
      const sessionPath = this.getSessionPath(id);
      const data = await readFile(sessionPath, "utf-8");
      return JSON.parse(data) as Session;
    } catch {
      return undefined;
    }
  }

  async update(id: string, updates: Partial<Session>): Promise<Session> {
    const existing = await this.read(id);
    if (!existing) {
      throw new Error(`Session ${id} not found`);
    }

    const updated: Session = {
      ...existing,
      ...updates,
      metadata: { ...existing.metadata, ...updates.metadata },
    };

    const sessionPath = this.getSessionPath(id);
    await writeFile(sessionPath, JSON.stringify(updated, null, 2), "utf-8");

    this.manifest.lastUpdated = new Date().toISOString();
    await this.saveManifest();

    return updated;
  }

  async delete(id: string): Promise<boolean> {
    try {
      const sessionPath = this.getSessionPath(id);
      await unlink(sessionPath);

      this.manifest.sessionCount--;
      this.manifest.lastUpdated = new Date().toISOString();
      await this.saveManifest();

      return true;
    } catch {
      return false;
    }
  }

  // ===== LISTING =====

  async list(filters?: SessionListFilters): Promise<SessionListResult> {
    const sessions: SessionSummary[] = [];

    try {
      const files = await readdir(this.baseDir);
      const sessionFiles = files.filter((f) => f.endsWith(".json") && f !== "manifest.json");

      for (const file of sessionFiles) {
        try {
          const data = await readFile(join(this.baseDir, file), "utf-8");
          const session = JSON.parse(data) as Session;

          if (this.matchesFilters(session, filters)) {
            sessions.push(this.toSummary(session));
          }
        } catch {
          // Skip invalid session files
          continue;
        }
      }
    } catch {
      // Directory doesn't exist or is empty
    }

    // Sort
    const sortBy = filters?.sortBy ?? "updated";
    const sortOrder = filters?.sortOrder ?? "desc";
    sessions.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case "created":
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case "updated":
          comparison = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
          break;
        case "title":
          comparison = a.title.localeCompare(b.title);
          break;
        case "cost":
          comparison = a.totalCost - b.totalCost;
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });

    // Pagination
    const pageSize = 20;
    const page = 1;
    const start = (page - 1) * pageSize;
    const paginated = sessions.slice(start, start + pageSize);

    return {
      sessions: paginated,
      total: sessions.length,
      page,
      pageSize,
    };
  }

  async listForks(parentId: string): Promise<SessionSummary[]> {
    const all = await this.list({ archived: true }); // Include archived to show all forks
    return all.sessions.filter((s) => s.parentId === parentId);
  }

  // ===== MESSAGE OPERATIONS =====

  async addMessage(sessionId: string, message: SessionMessage): Promise<SessionMessage> {
    const session = await this.read(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    session.messages.push(message);
    session.metadata.messageCount = session.messages.length;
    session.updatedAt = new Date();

    await this.update(sessionId, session);
    return message;
  }

  async updateMessage(
    sessionId: string,
    messageId: string,
    updates: Partial<SessionMessage>
  ): Promise<SessionMessage> {
    const session = await this.read(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const messageIndex = session.messages.findIndex((m) => m.id === messageId);
    if (messageIndex === -1) {
      throw new Error(`Message ${messageId} not found in session ${sessionId}`);
    }

    const existingMessage = session.messages[messageIndex];
    if (!existingMessage) {
      throw new Error(`Message ${messageId} at index ${messageIndex} not found`);
    }

    session.messages[messageIndex] = {
      ...existingMessage,
      ...updates,
    };
    session.updatedAt = new Date();

    await this.update(sessionId, session);
    const updatedMessage = session.messages[messageIndex];
    if (!updatedMessage) {
      throw new Error(`Failed to retrieve updated message at index ${messageIndex}`);
    }
    return updatedMessage;
  }

  async deleteMessage(sessionId: string, messageId: string): Promise<boolean> {
    const session = await this.read(sessionId);
    if (!session) {
      return false;
    }

    const messageIndex = session.messages.findIndex((m) => m.id === messageId);
    if (messageIndex === -1) {
      return false;
    }

    session.messages.splice(messageIndex, 1);
    session.metadata.messageCount = session.messages.length;
    session.updatedAt = new Date();

    await this.update(sessionId, session);
    return true;
  }

  // ===== FORKING =====

  async fork(sourceId: string, newSession: Session): Promise<Session> {
    // Ensure source exists
    const source = await this.read(sourceId);
    if (!source) {
      throw new Error(`Source session ${sourceId} not found`);
    }

    // Create the forked session
    return this.create(newSession);
  }

  // ===== SYNC =====

  async getSyncStatus(): Promise<CloudSyncStatus> {
    return { ...this.syncStatus };
  }

  // ===== EXPORT/IMPORT =====

  async exportSession(id: string, format: SessionExportFormat): Promise<SessionExportResult> {
    const session = await this.read(id);
    if (!session) {
      throw new Error(`Session ${id} not found`);
    }

    // Filter messages by date range if specified
    let messages = session.messages;
    if (format.dateRange) {
      messages = messages.filter((m) => {
        const date = new Date(m.timestamp);
        if (format.dateRange?.from && date < format.dateRange.from) return false;
        if (format.dateRange?.to && date > format.dateRange.to) return false;
        return true;
      });
    }

    let content: string;
    let filename: string;
    let mimeType: string;

    switch (format.format) {
      case "json": {
        const exportData = {
          session: {
            id: session.id,
            title: session.title,
            description: session.description,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            parentId: session.parentId,
            tags: session.tags,
            ...(format.includeMetadata && {
              metadata: session.metadata,
            }),
          },
          messages: messages.map((m) => ({
            ...m,
            ...(format.includeCosts && { metadata: m.metadata }),
          })),
        };
        content = JSON.stringify(exportData, null, 2);
        filename = `session-${id}-export.json`;
        mimeType = "application/json";
        break;
      }

      case "markdown": {
        const lines: string[] = [
          `# ${session.title}`,
          "",
          session.description ?? "",
          "",
          `**Created:** ${new Date(session.createdAt).toLocaleString()}`,
          `**Messages:** ${messages.length}`,
          ...(format.includeMetadata && session.metadata.model
            ? [`**Model:** ${session.metadata.model}`]
            : []),
          ...(format.includeCosts && session.metadata.totalCost > 0
            ? [`**Total Cost:** $${session.metadata.totalCost.toFixed(4)}`]
            : []),
          "",
          "---",
          "",
        ];

        for (const msg of messages) {
          const roleLabel = msg.role.charAt(0).toUpperCase() + msg.role.slice(1);
          lines.push(`### ${roleLabel} (${new Date(msg.timestamp).toLocaleString()})`);
          lines.push("");
          lines.push(msg.content);
          lines.push("");
          if (format.includeCosts && msg.metadata?.cost) {
            lines.push(`*Cost: $${msg.metadata.cost.total.toFixed(6)}*`);
            lines.push("");
          }
          lines.push("---");
          lines.push("");
        }

        content = lines.join("\n");
        filename = `session-${id}-export.md`;
        mimeType = "text/markdown";
        break;
      }

      case "html": {
        const htmlLines: string[] = [
          "<!DOCTYPE html>",
          "<html>",
          "<head>",
          `  <title>${this.escapeHtml(session.title)}</title>`,
          "  <style>",
          "    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; }",
          "    .header { border-bottom: 2px solid #eee; padding-bottom: 20px; margin-bottom: 30px; }",
          "    .message { margin: 20px 0; padding: 15px; border-radius: 8px; }",
          "    .user { background: #f0f7ff; }",
          "    .assistant { background: #f6f6f6; }",
          "    .system { background: #fffbeb; font-style: italic; }",
          "    .role { font-weight: bold; color: #666; margin-bottom: 8px; }",
          "    .timestamp { font-size: 0.85em; color: #999; }",
          "    .metadata { font-size: 0.8em; color: #666; margin-top: 10px; }",
          "    pre { background: #f4f4f4; padding: 10px; border-radius: 4px; overflow-x: auto; }",
          "    code { background: #f4f4f4; padding: 2px 5px; border-radius: 3px; }",
          "  </style>",
          "</head>",
          "<body>",
          '  <div class="header">',
          `    <h1>${this.escapeHtml(session.title)}</h1>`,
          session.description ? `    <p>${this.escapeHtml(session.description)}</p>` : "",
          `    <p class="timestamp">Created: ${new Date(session.createdAt).toLocaleString()}</p>`,
          format.includeMetadata && session.metadata.model
            ? `    <p>Model: ${this.escapeHtml(session.metadata.model)}</p>`
            : "",
          format.includeCosts && session.metadata.totalCost > 0
            ? `    <p>Total Cost: $${session.metadata.totalCost.toFixed(4)}</p>`
            : "",
          "  </div>",
        ];

        for (const msg of messages) {
          const roleClass = msg.role;
          htmlLines.push(`  <div class="message ${roleClass}">`);
          htmlLines.push(
            `    <div class="role">${msg.role.charAt(0).toUpperCase() + msg.role.slice(1)} <span class="timestamp">${new Date(msg.timestamp).toLocaleString()}</span></div>`
          );
          htmlLines.push(`    <div class="content">${this.escapeHtml(msg.content).replace(/\n/g, "<br>")}</div>`);

          if (format.includeCosts && msg.metadata?.cost) {
            htmlLines.push(
              `    <div class="metadata">Cost: $${msg.metadata.cost.total.toFixed(6)}</div>`
            );
          }

          htmlLines.push("  </div>");
        }

        htmlLines.push("</body>");
        htmlLines.push("</html>");

        content = htmlLines.join("\n");
        filename = `session-${id}-export.html`;
        mimeType = "text/html";
        break;
      }

      case "txt": {
        const txtLines: string[] = [
          `Title: ${session.title}`,
          session.description ? `Description: ${session.description}` : "",
          `Created: ${new Date(session.createdAt).toLocaleString()}`,
          `Updated: ${new Date(session.updatedAt).toLocaleString()}`,
          `Messages: ${messages.length}`,
          "",
          "=".repeat(60),
          "",
        ];

        for (const msg of messages) {
          txtLines.push(`[${msg.role.toUpperCase()}] ${new Date(msg.timestamp).toLocaleString()}`);
          txtLines.push("-".repeat(40));
          txtLines.push(msg.content);
          txtLines.push("");
          txtLines.push("=".repeat(60));
          txtLines.push("");
        }

        content = txtLines.join("\n");
        filename = `session-${id}-export.txt`;
        mimeType = "text/plain";
        break;
      }

      default:
        throw new Error(`Unsupported export format: ${format.format}`);
    }

    return { content, filename, mimeType };
  }

  async importSession(data: string, format: "json" | "markdown" | "txt"): Promise<Session> {
    const now = new Date();

    switch (format) {
      case "json": {
        const importData = JSON.parse(data);
        const session: Session = {
          id: this.generateId(),
          title: importData.session?.title ?? "Imported Session",
          description: importData.session?.description,
          createdAt: now,
          updatedAt: now,
          messages: (importData.messages ?? []).map((m: SessionMessage) => ({
            ...m,
            id: m.id ?? this.generateId(),
            timestamp: new Date(m.timestamp),
          })),
          metadata: {
            provider: importData.session?.metadata?.provider,
            model: importData.session?.metadata?.model,
            totalCost: 0,
            totalTokens: 0,
            messageCount: (importData.messages ?? []).length,
            customFields: { importedFrom: importData.session?.id },
          },
          forkCount: 0,
          isArchived: false,
          tags: ["imported"],
        };
        return this.create(session);
      }

      case "markdown":
      case "txt": {
        // Simple text import - create session with single message
        const session: Session = {
          id: this.generateId(),
          title: "Imported Conversation",
          description: `Imported from ${format.toUpperCase()}`,
          createdAt: now,
          updatedAt: now,
          messages: [
            {
              id: this.generateId(),
              role: "user",
              content: data,
              timestamp: now,
            },
          ],
          metadata: {
            totalCost: 0,
            totalTokens: 0,
            messageCount: 1,
            customFields: { importedFormat: format },
          },
          forkCount: 0,
          isArchived: false,
          tags: ["imported"],
        };
        return this.create(session);
      }

      default:
        throw new Error(`Unsupported import format: ${format}`);
    }
  }

  // ===== CLEANUP =====

  async close(): Promise<void> {
    // Nothing to close for file-based storage
  }

  // ===== HELPERS =====

  private getSessionPath(id: string): string {
    return join(this.baseDir, `${id}.json`);
  }

  private async saveManifest(): Promise<void> {
    await writeFile(this.manifestPath, JSON.stringify(this.manifest, null, 2), "utf-8");
  }

  private toSummary(session: Session): SessionSummary {
    return {
      id: session.id,
      title: session.title,
      description: session.description,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      messageCount: session.metadata.messageCount,
      totalCost: session.metadata.totalCost,
      provider: session.metadata.provider,
      model: session.metadata.model,
      isFork: !!session.parentId,
      parentId: session.parentId,
      tags: session.tags,
      isArchived: session.isArchived,
    };
  }

  private matchesFilters(session: Session, filters?: SessionListFilters): boolean {
    if (!filters) return true;

    // Archived filter
    if (filters.archived !== undefined && session.isArchived !== filters.archived) {
      return false;
    }

    // Provider filter
    if (filters.provider && session.metadata.provider !== filters.provider) {
      return false;
    }

    // Model filter
    if (filters.model && session.metadata.model !== filters.model) {
      return false;
    }

    // Tags filter
    if (filters.tags && filters.tags.length > 0) {
      const hasTag = filters.tags.some((tag) => session.tags.includes(tag));
      if (!hasTag) return false;
    }

    // Search filter
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      const matchesSearch =
        session.title.toLowerCase().includes(searchLower) ||
        session.description?.toLowerCase().includes(searchLower) ||
        session.messages.some((m) => m.content.toLowerCase().includes(searchLower));
      if (!matchesSearch) return false;
    }

    // Date range filter
    if (filters.startDate && new Date(session.createdAt) < filters.startDate) {
      return false;
    }
    if (filters.endDate && new Date(session.createdAt) > filters.endDate) {
      return false;
    }

    return true;
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
}

// Export factory function
export async function createFileSessionStorage(baseDir: string): Promise<FileSessionStorage> {
  const storage = new FileSessionStorage(baseDir);
  await storage.initialize();
  return storage;
}
