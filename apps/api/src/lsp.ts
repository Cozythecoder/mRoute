/**
 * LSP API Routes - RESTful API for Language Server Protocol
 * Provides endpoints for language server management and language features
 */

import type { Server, IncomingMessage, ServerResponse } from "node:http";
import type { LSPManager, LSPServerConfig } from "@mroute/core";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let LSPManagerClass: typeof LSPManager;

try {
  LSPManagerClass = require("@mroute/core").LSPManager;
} catch {
  // Fallback for when @mroute/core isn't built yet
  LSPManagerClass = class MockLSPManager {
    async loadConfig() {}
    async saveConfig() {}
    registerServer() {}
    unregisterServer() { return false; }
    listServers() { return []; }
    getServerConfig() { return undefined; }
    getAllServerStatuses() { return []; }
    getServerStatus() { return undefined; }
    async startServer() { return { success: false, error: "LSP not available" }; }
    async stopServer() {}
    async stopAll() {}
    getServerForFile() { return undefined; }
    async ensureServerForFile() { return null; }
    async openDocument() {}
    async changeDocument() {}
    async closeDocument() {}
    async getHover() { return null; }
    async getDefinition() { return null; }
    async getReferences() { return null; }
    async getCompletions() { return null; }
    async getDocumentSymbols() { return null; }
    async getCodeActions() { return null; }
    getDiagnostics() { return undefined; }
    async formatDocument() { return null; }
    async getSignatureHelp() { return null; }
    async rename() { return null; }
    async executeCommand() { return null; }
    async addPredefinedServer(): Promise<LSPServerConfig> {
      throw new Error("LSP not available");
    }
    async isServerAvailable() { return false; }
    on() { return this; }
    off() { return this; }
    emit() { return false; }
  } as unknown as typeof LSPManager;
}

// Store LSP manager instance
let lspManager: LSPManager | null = null;

export interface LSPAPIOptions {
  configPath?: string;
  requestTimeout?: number;
}

export async function getLSPManager(options: LSPAPIOptions = {}): Promise<LSPManager> {
  if (!lspManager) {
    lspManager = new LSPManagerClass({
      configPath: options.configPath ?? ".mroute/lsp.json",
      requestTimeout: options.requestTimeout ?? 30000,
    });
    await lspManager.loadConfig();
  }
  return lspManager;
}

export async function destroyLSPManager(): Promise<void> {
  if (lspManager) {
    await lspManager.stopAll();
    lspManager = null;
  }
}

// JSON response helper
function jsonResponse(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

// Parse request body
async function parseBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

// URL pattern matcher
function matchPattern(url: string, pattern: string): boolean {
  const regex = new RegExp(`^${pattern.replace(/:id/g, "([^/]+)")}$`);
  return regex.test(url);
}

// Extract path parameter
function getParam(url: string, pattern: string, paramName: string): string | undefined {
  const regex = new RegExp(`^${pattern.replace(/:id/g, "([^/]+)")}$`);
  const match = regex.exec(url);
  return match?.[1];
}

/**
 * Handle LSP API routes
 */
export async function handleLSPRoutes(
  url: string,
  method: string,
  body: string,
  req: IncomingMessage,
  res: ServerResponse,
  options: LSPAPIOptions = {}
): Promise<{ status: number; body: unknown } | null> {
  const lspManager = await getLSPManager(options);

  // GET /api/lsp/servers - List LSP servers
  if (url === "/api/lsp/servers" && method === "GET") {
    const statuses = lspManager.getAllServerStatuses();
    return {
      status: 200,
      body: {
        servers: statuses,
      },
    };
  }

  // POST /api/lsp/servers - Add LSP server
  if (url === "/api/lsp/servers" && method === "POST") {
    const payload = JSON.parse(body || "{}") as Partial<LSPServerConfig>;

    if (!payload.id || !payload.name || !payload.languageId || !payload.command) {
      return {
        status: 400,
        body: { error: "Missing required fields: id, name, languageId, command" },
      };
    }

    const config: LSPServerConfig = {
      id: payload.id,
      name: payload.name,
      languageId: payload.languageId,
      fileExtensions: payload.fileExtensions ?? [],
      command: payload.command,
      args: payload.args,
      env: payload.env,
      cwd: payload.cwd,
      enabled: payload.enabled ?? true,
      autoStart: payload.autoStart ?? false,
      initializationOptions: payload.initializationOptions,
      settings: payload.settings,
    };

    await lspManager.registerServer(config);

    return {
      status: 201,
      body: { success: true, server: config },
    };
  }

  // DELETE /api/lsp/servers/:id - Remove server
  if (matchPattern(url, "/api/lsp/servers/:id") && method === "DELETE") {
    const serverId = getParam(url, "/api/lsp/servers/:id", "id")!;
    const removed = await lspManager.unregisterServer(serverId);

    if (!removed) {
      return {
        status: 404,
        body: { error: `Server ${serverId} not found` },
      };
    }

    return {
      status: 200,
      body: { success: true, message: `Server ${serverId} removed` },
    };
  }

  // POST /api/lsp/servers/:id/start - Start server
  if (matchPattern(url, "/api/lsp/servers/:id/start") && method === "POST") {
    const serverId = getParam(url, "/api/lsp/servers/:id/start", "id")!;
    const payload = JSON.parse(body || "{}") as { rootUri?: string };

    const result = await lspManager.startServer(serverId, payload.rootUri);

    if (!result.success) {
      return {
        status: 500,
        body: { error: result.error || "Failed to start server" },
      };
    }

    const status = lspManager.getServerStatus(serverId);
    return {
      status: 200,
      body: { success: true, status },
    };
  }

  // POST /api/lsp/servers/:id/stop - Stop server
  if (matchPattern(url, "/api/lsp/servers/:id/stop") && method === "POST") {
    const serverId = getParam(url, "/api/lsp/servers/:id/stop", "id")!;
    await lspManager.stopServer(serverId);

    const status = lspManager.getServerStatus(serverId);
    return {
      status: 200,
      body: { success: true, status },
    };
  }

  // GET /api/lsp/servers/:id - Get server details
  if (matchPattern(url, "/api/lsp/servers/:id") && method === "GET") {
    const serverId = getParam(url, "/api/lsp/servers/:id", "id")!;
    const config = lspManager.getServerConfig(serverId);

    if (!config) {
      return {
        status: 404,
        body: { error: `Server ${serverId} not found` },
      };
    }

    const status = lspManager.getServerStatus(serverId);
    return {
      status: 200,
      body: { config, status },
    };
  }

  // POST /api/lsp/servers/:id/documents/open - Open document
  if (matchPattern(url, "/api/lsp/servers/:id/documents/open") && method === "POST") {
    const serverId = getParam(url, "/api/lsp/servers/:id/documents/open", "id")!;
    const payload = JSON.parse(body || "{}") as {
      uri: string;
      languageId: string;
      version: number;
      text: string;
    };

    if (!payload.uri || typeof payload.version !== "number" || typeof payload.text !== "string") {
      return {
        status: 400,
        body: { error: "Missing required fields: uri, version, text" },
      };
    }

    try {
      await lspManager.openDocument(serverId, {
        uri: payload.uri,
        languageId: payload.languageId || "plaintext",
        version: payload.version,
        text: payload.text,
      });

      return {
        status: 200,
        body: { success: true },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/servers/:id/documents/change - Change document
  if (matchPattern(url, "/api/lsp/servers/:id/documents/change") && method === "POST") {
    const serverId = getParam(url, "/api/lsp/servers/:id/documents/change", "id")!;
    const payload = JSON.parse(body || "{}") as {
      uri: string;
      version: number;
      contentChanges: Array<{ range?: unknown; rangeLength?: number; text: string }>;
    };

    if (!payload.uri || typeof payload.version !== "number" || !Array.isArray(payload.contentChanges)) {
      return {
        status: 400,
        body: { error: "Missing required fields: uri, version, contentChanges" },
      };
    }

    try {
      await lspManager.changeDocument(serverId, payload.uri, payload.version, payload.contentChanges);

      return {
        status: 200,
        body: { success: true },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/servers/:id/documents/close - Close document
  if (matchPattern(url, "/api/lsp/servers/:id/documents/close") && method === "POST") {
    const serverId = getParam(url, "/api/lsp/servers/:id/documents/close", "id")!;
    const payload = JSON.parse(body || "{}") as { uri: string };

    if (!payload.uri) {
      return {
        status: 400,
        body: { error: "Missing required field: uri" },
      };
    }

    try {
      await lspManager.closeDocument(serverId, payload.uri);

      return {
        status: 200,
        body: { success: true },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/hover - Get hover info
  if (url === "/api/lsp/hover" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      line: number;
      character: number;
      rootUri?: string;
    };

    if (typeof payload.line !== "number" || typeof payload.character !== "number") {
      return {
        status: 400,
        body: { error: "Missing required fields: line, character" },
      };
    }

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      // If no server specified but file path provided, auto-detect
      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const hover = await lspManager.getHover(serverId, fileUri, payload.line, payload.character);

      return {
        status: 200,
        body: { hover },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/definition - Go to definition
  if (url === "/api/lsp/definition" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      line: number;
      character: number;
      rootUri?: string;
    };

    if (typeof payload.line !== "number" || typeof payload.character !== "number") {
      return {
        status: 400,
        body: { error: "Missing required fields: line, character" },
      };
    }

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const definition = await lspManager.getDefinition(serverId, fileUri, payload.line, payload.character);

      return {
        status: 200,
        body: { definition },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/references - Find references
  if (url === "/api/lsp/references" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      line: number;
      character: number;
      includeDeclaration?: boolean;
      rootUri?: string;
    };

    if (typeof payload.line !== "number" || typeof payload.character !== "number") {
      return {
        status: 400,
        body: { error: "Missing required fields: line, character" },
      };
    }

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const references = await lspManager.getReferences(
        serverId,
        fileUri,
        payload.line,
        payload.character,
        payload.includeDeclaration ?? true
      );

      return {
        status: 200,
        body: { references },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/completions - Get completions
  if (url === "/api/lsp/completions" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      line: number;
      character: number;
      rootUri?: string;
    };

    if (typeof payload.line !== "number" || typeof payload.character !== "number") {
      return {
        status: 400,
        body: { error: "Missing required fields: line, character" },
      };
    }

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const completions = await lspManager.getCompletions(serverId, fileUri, payload.line, payload.character);

      return {
        status: 200,
        body: { completions },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/diagnostics - Get diagnostics
  if (url === "/api/lsp/diagnostics" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
    };

    if ((!payload.fileUri && !payload.filePath) || !payload.serverId) {
      return {
        status: 400,
        body: { error: "Missing required fields: serverId and fileUri or filePath" },
      };
    }

    try {
      const fileUri = payload.fileUri || `file://${payload.filePath}`;
      const diagnostics = lspManager.getDiagnostics(payload.serverId, fileUri);

      return {
        status: 200,
        body: { diagnostics: diagnostics ?? [] },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/symbols - Get document symbols
  if (url === "/api/lsp/symbols" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      rootUri?: string;
    };

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const symbols = await lspManager.getDocumentSymbols(serverId, fileUri);

      return {
        status: 200,
        body: { symbols },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/format - Format document
  if (url === "/api/lsp/format" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      tabSize?: number;
      insertSpaces?: boolean;
      rootUri?: string;
    };

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const edits = await lspManager.formatDocument(serverId, fileUri, {
        tabSize: payload.tabSize,
        insertSpaces: payload.insertSpaces,
      });

      return {
        status: 200,
        body: { edits },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/initialize - Initialize for file (auto-detect server)
  if (url === "/api/lsp/initialize" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      filePath: string;
      text?: string;
      rootUri?: string;
    };

    if (!payload.filePath) {
      return {
        status: 400,
        body: { error: "Missing required field: filePath" },
      };
    }

    try {
      // Auto-detect and start server
      const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);

      if (!server) {
        return {
          status: 404,
          body: { error: `No LSP server available for ${payload.filePath}` },
        };
      }

      // Open the document if text is provided
      if (payload.text !== undefined) {
        const fileUri = `file://${payload.filePath}`;
        const config = lspManager.getServerConfig(server.serverId);
        await lspManager.openDocument(server.serverId, {
          uri: fileUri,
          languageId: config?.languageId ?? "plaintext",
          version: 1,
          text: payload.text,
        });
      }

      const status = lspManager.getServerStatus(server.serverId);

      return {
        status: 200,
        body: { success: true, serverId: server.serverId, status },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // GET /api/lsp/languages - List available/predefined LSP servers
  if (url === "/api/lsp/languages" && method === "GET") {
    const { DefaultLSPServers } = await import("@mroute/core");
    const languages = Object.entries(DefaultLSPServers).map(([id, config]) => ({
      id,
      name: config.name,
      languageId: config.languageId,
      command: config.command,
      fileExtensions: config.fileExtensions,
    }));

    return {
      status: 200,
      body: { languages },
    };
  }

  // POST /api/lsp/languages/:id/add - Add predefined LSP server
  if (matchPattern(url, "/api/lsp/languages/:id/add") && method === "POST") {
    const languageId = getParam(url, "/api/lsp/languages/:id/add", "id")!;
    const payload = JSON.parse(body || "{}") as { customId?: string };

    try {
      const config = await lspManager.addPredefinedServer(
        languageId as keyof typeof import("@mroute/core").DefaultLSPServers,
        payload.customId
      );

      return {
        status: 201,
        body: { success: true, server: config },
      };
    } catch (error) {
      return {
        status: 400,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // POST /api/lsp/code-actions - Get code actions
  if (url === "/api/lsp/code-actions" && method === "POST") {
    const payload = JSON.parse(body || "{}") as {
      serverId?: string;
      fileUri?: string;
      filePath?: string;
      range: { start: { line: number; character: number }; end: { line: number; character: number } };
      diagnostics: unknown[];
      rootUri?: string;
    };

    if (!payload.range || !Array.isArray(payload.diagnostics)) {
      return {
        status: 400,
        body: { error: "Missing required fields: range, diagnostics" },
      };
    }

    try {
      let serverId = payload.serverId;
      let fileUri = payload.fileUri;

      if (!serverId && payload.filePath) {
        const server = await lspManager.ensureServerForFile(payload.filePath, payload.rootUri);
        if (server) {
          serverId = server.serverId;
          fileUri = `file://${payload.filePath}`;
        }
      }

      if (!serverId || !fileUri) {
        return {
          status: 400,
          body: { error: "Must provide serverId and fileUri, or filePath" },
        };
      }

      const codeActions = await lspManager.getCodeActions(
        serverId,
        fileUri,
        payload.range,
        payload.diagnostics as any
      );

      return {
        status: 200,
        body: { codeActions },
      };
    } catch (error) {
      return {
        status: 500,
        body: { error: error instanceof Error ? error.message : String(error) },
      };
    }
  }

  // No match
  return null;
}
