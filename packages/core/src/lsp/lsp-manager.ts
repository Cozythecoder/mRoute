/**
 * LSP (Language Server Protocol) Manager
 * Manages language server processes and communication
 */

import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { homedir } from "node:os";
import type {
  LSPServerConfig,
  LSPServerState,
  LSPServerStatus,
  LSPMessage,
  LSPManagerOptions,
  LSPManagerEvents,
  InitializeParams,
  InitializeResult,
  ServerCapabilities,
  TextDocumentItem,
  DidOpenTextDocumentParams,
  DidChangeTextDocumentParams,
  DidCloseTextDocumentParams,
  TextDocumentPositionParams,
  ReferenceParams,
  Hover,
  Location,
  Diagnostic,
  CompletionItem,
  CompletionList,
  DocumentSymbol,
  CodeAction,
  CodeActionParams,
  ClientCapabilities,
} from "./lsp-types.js";
import { MarkupKind, DefaultLSPServers, Command, TextEdit } from "./lsp-types.js";

/**
 * LSP Manager class for managing language servers
 */
export class LSPManager extends EventEmitter {
  private servers: Map<string, LSPServerState> = new Map();
  private configPath: string;
  private requestTimeout: number;
  private configs: Map<string, LSPServerConfig> = new Map();

  constructor(options: LSPManagerOptions = {}) {
    super();
    this.configPath = options.configPath ?? `${homedir()}/.mroute/lsp.json`;
    this.requestTimeout = options.requestTimeout ?? 30000;
  }

  /**
   * Load LSP configuration from file
   */
  async loadConfig(): Promise<void> {
    try {
      const content = await readFile(this.configPath, "utf8");
      const configs: LSPServerConfig[] = JSON.parse(content).servers ?? [];
      this.configs.clear();
      for (const config of configs) {
        this.configs.set(config.id, config);
      }
    } catch {
      // No config file yet, that's ok
      this.configs.clear();
    }
  }

  /**
   * Save LSP configuration to file
   */
  async saveConfig(): Promise<void> {
    await mkdir(dirname(this.configPath), { recursive: true });
    const configs = Array.from(this.configs.values());
    await writeFile(
      this.configPath,
      JSON.stringify({ servers: configs }, null, 2),
      "utf8"
    );
  }

  /**
   * Register a new LSP server configuration
   */
  async registerServer(config: LSPServerConfig): Promise<void> {
    // Stop if running
    await this.stopServer(config.id);
    this.configs.set(config.id, config);
    await this.saveConfig();
  }

  /**
   * Unregister an LSP server
   */
  async unregisterServer(serverId: string): Promise<boolean> {
    await this.stopServer(serverId);
    const result = this.configs.delete(serverId);
    if (result) {
      await this.saveConfig();
    }
    return result;
  }

  /**
   * List all configured LSP servers
   */
  listServers(): LSPServerConfig[] {
    return Array.from(this.configs.values());
  }

  /**
   * Get a specific server configuration
   */
  getServerConfig(serverId: string): LSPServerConfig | undefined {
    return this.configs.get(serverId);
  }

  /**
   * Get all server statuses
   */
  getAllServerStatuses(): LSPServerStatus[] {
    return Array.from(this.configs.values()).map((config) => {
      const state = this.servers.get(config.id);
      return {
        id: config.id,
        name: config.name,
        languageId: config.languageId,
        enabled: config.enabled,
        running: state?.process?.pid !== undefined && !state.process.killed,
        initialized: state?.initialized ?? false,
        capabilities: state?.capabilities,
        documentCount: state?.documents.size ?? 0,
        pendingRequestCount: state?.pendingRequests.size ?? 0,
      };
    });
  }

  /**
   * Get status for a specific server
   */
  getServerStatus(serverId: string): LSPServerStatus | undefined {
    const config = this.configs.get(serverId);
    if (!config) return undefined;

    const state = this.servers.get(serverId);
    return {
      id: config.id,
      name: config.name,
      languageId: config.languageId,
      enabled: config.enabled,
      running: state?.process?.pid !== undefined && !state.process.killed,
      initialized: state?.initialized ?? false,
      capabilities: state?.capabilities,
      documentCount: state?.documents.size ?? 0,
      pendingRequestCount: state?.pendingRequests.size ?? 0,
    };
  }

  /**
   * Start an LSP server
   */
  async startServer(serverId: string, rootUri?: string): Promise<{ success: boolean; error?: string }> {
    const config = this.configs.get(serverId);
    if (!config) {
      return { success: false, error: `Server ${serverId} not found` };
    }

    // Stop existing if running
    await this.stopServer(serverId);

    try {
      // Spawn the LSP server process
      const env = { ...process.env, ...config.env };
      const process_ = spawn(config.command, config.args ?? [], {
        env,
        cwd: config.cwd,
        stdio: ["pipe", "pipe", "pipe"],
      });

      // Initialize server state
      const state: LSPServerState = {
        config,
        process: process_,
        initialized: false,
        initializing: true,
        pendingRequests: new Map(),
        messageBuffer: "",
        nextRequestId: 1,
        documents: new Map(),
        diagnostics: new Map(),
      };

      this.servers.set(serverId, state);

      // Set up process event handlers
      process_.on("exit", (code) => {
        this.emit("server:stopped", { serverId, code });
        this.cleanupServer(serverId);
      });

      process_.on("error", (error) => {
        this.emit("server:error", { serverId, error });
        this.cleanupServer(serverId);
      });

      // Set up stdout data handler for LSP messages
      process_.stdout?.on("data", (data: Buffer) => {
        this.handleServerData(serverId, data);
      });

      // Set up stderr handler for logging
      process_.stderr?.on("data", (data: Buffer) => {
        // Log stderr output
        const message = data.toString().trim();
        if (message) {
          this.emit("server:error", {
            serverId,
            error: new Error(`LSP stderr: ${message}`),
          });
        }
      });

      // Emit started event
      this.emit("server:started", { serverId, pid: process_.pid ?? 0 });

      // Initialize the server
      const initResult = await this.initializeServer(serverId, rootUri);
      if (!initResult) {
        await this.stopServer(serverId);
        return { success: false, error: "Failed to initialize server" };
      }

      state.initialized = true;
      state.initializing = false;
      state.capabilities = initResult.capabilities;

      this.emit("server:initialized", {
        serverId,
        capabilities: initResult.capabilities,
      });

      // Send workspace/didChangeConfiguration with settings
      if (config.settings) {
        await this.sendNotification(serverId, "workspace/didChangeConfiguration", {
          settings: config.settings,
        });
      }

      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.emit("server:error", { serverId, error: error as Error });
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Stop an LSP server
   */
  async stopServer(serverId: string): Promise<void> {
    const state = this.servers.get(serverId);
    if (!state?.process) return;

    try {
      // Send shutdown request
      if (state.initialized && !state.process.killed) {
        await this.sendRequest(serverId, "shutdown", {});
        await this.sendNotification(serverId, "exit", {});
      }

      // Kill the process if still running
      if (!state.process.killed) {
        state.process.kill("SIGTERM");
        // Wait a bit, then force kill
        setTimeout(() => {
          if (!state.process?.killed) {
            state.process?.kill("SIGKILL");
          }
        }, 5000);
      }
    } catch {
      // Ignore errors during shutdown
    }

    this.cleanupServer(serverId);
  }

  /**
   * Stop all LSP servers
   */
  async stopAll(): Promise<void> {
    const promises = Array.from(this.servers.keys()).map((id) =>
      this.stopServer(id)
    );
    await Promise.all(promises);
  }

  /**
   * Clean up server state
   */
  private cleanupServer(serverId: string): void {
    const state = this.servers.get(serverId);
    if (state) {
      // Reject all pending requests
      for (const [id, { reject }] of state.pendingRequests) {
        reject(new Error(`Server ${serverId} stopped`));
        state.pendingRequests.delete(id);
      }
      this.servers.delete(serverId);
    }
  }

  /**
   * Handle data from LSP server stdout
   */
  private handleServerData(serverId: string, data: Buffer): void {
    const state = this.servers.get(serverId);
    if (!state) return;

    state.messageBuffer += data.toString();

    // Process complete messages
    while (true) {
      const headerEnd = state.messageBuffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) break;

      // Parse Content-Length header
      const header = state.messageBuffer.substring(0, headerEnd);
      const contentLengthMatch = header.match(/Content-Length: (\d+)/i);
      if (!contentLengthMatch) {
        // Invalid header, clear buffer
        state.messageBuffer = "";
        break;
      }

      const contentLength = parseInt(contentLengthMatch[1]!, 10);
      const messageStart = headerEnd + 4;

      if (state.messageBuffer.length < messageStart + contentLength) {
        // Wait for more data
        break;
      }

      // Extract and parse message
      const messageStr = state.messageBuffer.substring(
        messageStart,
        messageStart + contentLength
      );
      state.messageBuffer = state.messageBuffer.substring(
        messageStart + contentLength
      );

      try {
        const message = JSON.parse(messageStr) as LSPMessage;
        this.handleMessage(serverId, message);
      } catch (error) {
        this.emit("server:error", {
          serverId,
          error: new Error(`Failed to parse LSP message: ${String(error)}`),
        });
      }
    }
  }

  /**
   * Handle an LSP message from server
   */
  private handleMessage(serverId: string, message: LSPMessage): void {
    const state = this.servers.get(serverId);
    if (!state) return;

    this.emit("message:received", { serverId, message });

    // Handle response
    if (message.id !== undefined) {
      if ("result" in message || "error" in message) {
        // This is a response
        const pending = state.pendingRequests.get(message.id);
        if (pending) {
          state.pendingRequests.delete(message.id);
          if (message.error) {
            pending.reject(
              new Error(
                `LSP error ${message.error.code}: ${message.error.message}`
              )
            );
          } else {
            pending.resolve(message.result);
          }
        }
      }
    }

    // Handle server-to-client notifications
    if (message.method) {
      switch (message.method) {
        case "textDocument/publishDiagnostics": {
          const params = message.params as {
            uri: string;
            diagnostics: Diagnostic[];
          };
          if (params) {
            state.diagnostics.set(params.uri, params.diagnostics);
            this.emit("diagnostics:received", {
              serverId,
              uri: params.uri,
              diagnostics: params.diagnostics,
            });
          }
          break;
        }
        case "window/showMessage": {
          // Handle show message
          break;
        }
        case "window/logMessage": {
          // Handle log message
          break;
        }
      }
    }
  }

  /**
   * Send a request to the LSP server
   */
  private async sendRequest(
    serverId: string,
    method: string,
    params: unknown
  ): Promise<unknown> {
    const state = this.servers.get(serverId);
    if (!state?.process?.stdin) {
      throw new Error(`Server ${serverId} is not running`);
    }

    const id = state.nextRequestId++;
    const message: LSPMessage = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      // Set timeout
      const timeout = setTimeout(() => {
        state.pendingRequests.delete(id);
        reject(new Error(`Request ${method} timed out`));
      }, this.requestTimeout);

      // Store pending request
      state.pendingRequests.set(id, {
        resolve: (value) => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });

      // Send message
      this.sendMessage(serverId, message);
    });
  }

  /**
   * Send a notification to the LSP server
   */
  private async sendNotification(
    serverId: string,
    method: string,
    params: unknown
  ): Promise<void> {
    const state = this.servers.get(serverId);
    if (!state?.process?.stdin) {
      throw new Error(`Server ${serverId} is not running`);
    }

    const message: LSPMessage = {
      jsonrpc: "2.0",
      method,
      params,
    };

    this.sendMessage(serverId, message);
  }

  /**
   * Send an LSP message to the server
   */
  private sendMessage(serverId: string, message: LSPMessage): void {
    const state = this.servers.get(serverId);
    if (!state?.process?.stdin) return;

    const messageStr = JSON.stringify(message);
    const data = `Content-Length: ${Buffer.byteLength(messageStr)}\r\n\r\n${messageStr}`;

    state.process.stdin.write(data);
    this.emit("message:sent", { serverId, message });
  }

  /**
   * Initialize the LSP server
   */
  private async initializeServer(
    serverId: string,
    rootUri?: string
  ): Promise<InitializeResult | null> {
    const clientCapabilities: ClientCapabilities = {
      workspace: {
        applyEdit: true,
        workspaceEdit: {},
        didChangeConfiguration: { dynamicRegistration: true },
        didChangeWatchedFiles: { dynamicRegistration: true },
        workspaceFolders: true,
        configuration: true,
      },
      textDocument: {
        synchronization: {
          dynamicRegistration: true,
          willSave: true,
          willSaveWaitUntil: true,
          didSave: true,
        },
        completion: {
          dynamicRegistration: true,
          completionItem: {
            snippetSupport: true,
            commitCharactersSupport: true,
            documentationFormat: [MarkupKind.Markdown, MarkupKind.PlainText],
            deprecatedSupport: true,
            preselectSupport: true,
            tagSupport: { valueSet: [1] },
            insertReplaceSupport: true,
            resolveSupport: { properties: ["documentation", "detail", "additionalTextEdits"] },
            insertTextModeSupport: { valueSet: [1, 2] },
            labelDetailsSupport: true,
          },
          completionItemKind: { valueSet: Array.from({ length: 25 }, (_, i) => i + 1) },
          contextSupport: true,
        },
        hover: {
          dynamicRegistration: true,
          contentFormat: [MarkupKind.Markdown, MarkupKind.PlainText],
        },
        signatureHelp: {
          dynamicRegistration: true,
          signatureInformation: {
            documentationFormat: [MarkupKind.Markdown, MarkupKind.PlainText],
            activeParameterSupport: true,
            parameterInformation: { labelOffsetSupport: true },
          },
          contextSupport: true,
        },
        definition: { dynamicRegistration: true, linkSupport: true },
        typeDefinition: { dynamicRegistration: true, linkSupport: true },
        implementation: { dynamicRegistration: true, linkSupport: true },
        references: { dynamicRegistration: true },
        documentHighlight: { dynamicRegistration: true },
        documentSymbol: {
          dynamicRegistration: true,
          symbolKind: { valueSet: Array.from({ length: 26 }, (_, i) => i + 1) },
          hierarchicalDocumentSymbolSupport: true,
          tagSupport: { valueSet: [1] },
          labelSupport: true,
        },
        codeAction: {
          dynamicRegistration: true,
          codeActionLiteralSupport: {
            codeActionKind: { valueSet: ["", "quickfix", "refactor", "source"] },
          },
          isPreferredSupport: true,
          disabledSupport: true,
          dataSupport: true,
          resolveSupport: { properties: ["edit"] },
          honorsChangeAnnotations: true,
        },
        codeLens: { dynamicRegistration: true },
        formatting: { dynamicRegistration: true },
        rangeFormatting: { dynamicRegistration: true },
        onTypeFormatting: { dynamicRegistration: true },
        rename: {
          dynamicRegistration: true,
          prepareSupport: true,
          prepareSupportDefaultBehavior: 1,
          honorsChangeAnnotations: true,
        },
        documentLink: { dynamicRegistration: true, tooltipSupport: true },
        colorProvider: { dynamicRegistration: true },
        foldingRange: {
          dynamicRegistration: true,
          rangeLimit: 5000,
          lineFoldingOnly: false,
          foldingRangeKind: { valueSet: ["comment", "imports", "region"] },
          foldingRange: { collapsedText: true },
        },
        declaration: { dynamicRegistration: true, linkSupport: true },
        selectionRange: { dynamicRegistration: true },
        callHierarchy: { dynamicRegistration: true },
        semanticTokens: {
          dynamicRegistration: true,
          requests: { full: { delta: true }, range: true },
          tokenTypes: [
            "namespace", "type", "class", "enum", "interface", "struct", "typeParameter", "parameter",
            "variable", "property", "enumMember", "event", "function", "method", "macro", "keyword",
            "modifier", "comment", "string", "number", "regexp", "operator",
          ],
          tokenModifiers: [
            "declaration", "definition", "readonly", "static", "deprecated", "abstract", "async",
            "modification", "documentation", "defaultLibrary",
          ],
          formats: ["relative"],
          overlappingTokenSupport: true,
          multilineTokenSupport: true,
          serverCancelSupport: true,
          augmentsSyntaxTokens: true,
        },
        linkedEditingRange: { dynamicRegistration: true },
        inlayHint: { dynamicRegistration: true },
        typeHierarchy: { dynamicRegistration: true },
        inlineValue: { dynamicRegistration: true },
        moniker: { dynamicRegistration: true },
      },
      window: {
        workDoneProgress: true,
        showMessage: { messageActionItem: { additionalPropertiesSupport: true } },
        showDocument: { support: true },
      },
      general: {
        staleRequestSupport: { cancel: true, retryOnContentModified: ["textDocument/inlayHint"] },
        regularExpressions: { engine: "ECMAScript", version: "ES2020" },
        markdown: { parser: "marked", version: "1.1.0" },
        positionEncodings: ["utf-16"],
      },
    };

    const params: InitializeParams = {
      processId: process.pid,
      rootUri: rootUri ?? null,
      capabilities: clientCapabilities,
      workspaceFolders: rootUri
        ? [{ uri: rootUri, name: "workspace" }]
        : null,
      trace: "off",
    };

    try {
      const result = await this.sendRequest(serverId, "initialize", params);
      // Send initialized notification
      await this.sendNotification(serverId, "initialized", {});
      return result as InitializeResult;
    } catch (error) {
      this.emit("server:error", { serverId, error: error as Error });
      return null;
    }
  }

  /**
   * Get the appropriate LSP server for a file
   */
  getServerForFile(filePath: string): LSPServerConfig | undefined {
    const ext = extname(filePath).toLowerCase();
    for (const config of this.configs.values()) {
      if (config.enabled && config.fileExtensions.includes(ext)) {
        return config;
      }
    }
    return undefined;
  }

  /**
   * Ensure a server is running for a file
   */
  async ensureServerForFile(
    filePath: string,
    rootUri?: string
  ): Promise<{ serverId: string; state: LSPServerState } | null> {
    const config = this.getServerForFile(filePath);
    if (!config) return null;

    let state = this.servers.get(config.id);
    if (!state?.initialized) {
      const result = await this.startServer(config.id, rootUri);
      if (!result.success) return null;
      state = this.servers.get(config.id);
      if (!state) return null;
    }

    return { serverId: config.id, state };
  }

  /**
   * Open a text document
   */
  async openDocument(
    serverId: string,
    document: TextDocumentItem
  ): Promise<void> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    state.documents.set(document.uri, document);

    await this.sendNotification(serverId, "textDocument/didOpen", {
      textDocument: document,
    });
  }

  /**
   * Change a text document
   */
  async changeDocument(
    serverId: string,
    uri: string,
    version: number,
    contentChanges: Array<{ range?: unknown; rangeLength?: number; text: string }>
  ): Promise<void> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    const doc = state.documents.get(uri);
    if (doc) {
      doc.version = version;
    }

    await this.sendNotification(serverId, "textDocument/didChange", {
      textDocument: { uri, version },
      contentChanges,
    });
  }

  /**
   * Close a text document
   */
  async closeDocument(serverId: string, uri: string): Promise<void> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    state.documents.delete(uri);

    await this.sendNotification(serverId, "textDocument/didClose", {
      textDocument: { uri },
    });
  }

  /**
   * Get hover information
   */
  async getHover(
    serverId: string,
    fileUri: string,
    line: number,
    character: number
  ): Promise<Hover | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.hoverProvider) {
      throw new Error(`Server ${serverId} does not support hover`);
    }

    const result = await this.sendRequest(serverId, "textDocument/hover", {
      textDocument: { uri: fileUri },
      position: { line, character },
    });

    return result as Hover | null;
  }

  /**
   * Go to definition
   */
  async getDefinition(
    serverId: string,
    fileUri: string,
    line: number,
    character: number
  ): Promise<Location | Location[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.definitionProvider) {
      throw new Error(`Server ${serverId} does not support go to definition`);
    }

    const result = await this.sendRequest(serverId, "textDocument/definition", {
      textDocument: { uri: fileUri },
      position: { line, character },
    });

    return result as Location | Location[] | null;
  }

  /**
   * Find references
   */
  async getReferences(
    serverId: string,
    fileUri: string,
    line: number,
    character: number,
    includeDeclaration = true
  ): Promise<Location[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.referencesProvider) {
      throw new Error(`Server ${serverId} does not support references`);
    }

    const result = await this.sendRequest(serverId, "textDocument/references", {
      textDocument: { uri: fileUri },
      position: { line, character },
      context: { includeDeclaration },
    });

    return result as Location[] | null;
  }

  /**
   * Get completions
   */
  async getCompletions(
    serverId: string,
    fileUri: string,
    line: number,
    character: number
  ): Promise<CompletionList | CompletionItem[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.completionProvider) {
      throw new Error(`Server ${serverId} does not support completions`);
    }

    const result = await this.sendRequest(serverId, "textDocument/completion", {
      textDocument: { uri: fileUri },
      position: { line, character },
    });

    return result as CompletionList | CompletionItem[] | null;
  }

  /**
   * Get document symbols
   */
  async getDocumentSymbols(
    serverId: string,
    fileUri: string
  ): Promise<DocumentSymbol[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.documentSymbolProvider) {
      throw new Error(`Server ${serverId} does not support document symbols`);
    }

    const result = await this.sendRequest(
      serverId,
      "textDocument/documentSymbol",
      {
        textDocument: { uri: fileUri },
      }
    );

    return result as DocumentSymbol[] | null;
  }

  /**
   * Get code actions
   */
  async getCodeActions(
    serverId: string,
    fileUri: string,
    range: { start: { line: number; character: number }; end: { line: number; character: number } },
    diagnostics: Diagnostic[]
  ): Promise<(CodeAction | Command)[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.codeActionProvider) {
      throw new Error(`Server ${serverId} does not support code actions`);
    }

    const result = await this.sendRequest(serverId, "textDocument/codeAction", {
      textDocument: { uri: fileUri },
      range,
      context: { diagnostics },
    });

    return result as (CodeAction | Command)[] | null;
  }

  /**
   * Get diagnostics for a document
   */
  getDiagnostics(serverId: string, fileUri: string): Diagnostic[] | undefined {
    const state = this.servers.get(serverId);
    if (!state) return undefined;

    return state.diagnostics.get(fileUri);
  }

  /**
   * Format document
   */
  async formatDocument(
    serverId: string,
    fileUri: string,
    options?: { tabSize?: number; insertSpaces?: boolean }
  ): Promise<TextEdit[] | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.formattingProvider) {
      throw new Error(`Server ${serverId} does not support formatting`);
    }

    const result = await this.sendRequest(serverId, "textDocument/formatting", {
      textDocument: { uri: fileUri },
      options: {
        tabSize: options?.tabSize ?? 2,
        insertSpaces: options?.insertSpaces ?? true,
      },
    });

    return result as TextEdit[] | null;
  }

  /**
   * Get signature help
   */
  async getSignatureHelp(
    serverId: string,
    fileUri: string,
    line: number,
    character: number
  ): Promise<unknown | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.signatureHelpProvider) {
      throw new Error(`Server ${serverId} does not support signature help`);
    }

    const result = await this.sendRequest(
      serverId,
      "textDocument/signatureHelp",
      {
        textDocument: { uri: fileUri },
        position: { line, character },
      }
    );

    return result;
  }

  /**
   * Rename symbol
   */
  async rename(
    serverId: string,
    fileUri: string,
    line: number,
    character: number,
    newName: string
  ): Promise<unknown | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.renameProvider) {
      throw new Error(`Server ${serverId} does not support rename`);
    }

    const result = await this.sendRequest(serverId, "textDocument/rename", {
      textDocument: { uri: fileUri },
      position: { line, character },
      newName,
    });

    return result;
  }

  /**
   * Execute workspace command
   */
  async executeCommand(
    serverId: string,
    command: string,
    args?: unknown[]
  ): Promise<unknown | null> {
    const state = this.servers.get(serverId);
    if (!state?.initialized) {
      throw new Error(`Server ${serverId} is not initialized`);
    }

    if (!state.capabilities?.executeCommandProvider) {
      throw new Error(`Server ${serverId} does not support execute command`);
    }

    const result = await this.sendRequest(serverId, "workspace/executeCommand", {
      command,
      arguments: args,
    });

    return result;
  }

  /**
   * Add a predefined LSP server
   */
  async addPredefinedServer(
    type: keyof typeof DefaultLSPServers,
    customId?: string
  ): Promise<LSPServerConfig> {
    const defaultConfig = DefaultLSPServers[type];
    if (!defaultConfig) {
      throw new Error(`Unknown LSP server type: ${type}`);
    }

    const config: LSPServerConfig = {
      ...defaultConfig,
      id: customId ?? type,
      enabled: true,
      autoStart: true,
    };

    await this.registerServer(config);
    return config;
  }

  /**
   * Check if a server type is available (command exists)
   */
  async isServerAvailable(type: keyof typeof DefaultLSPServers): Promise<boolean> {
    const config = DefaultLSPServers[type];
    if (!config) return false;

    return new Promise((resolve) => {
      const { spawn } = require("node:child_process");
      const child = spawn("which", [config.command], { stdio: "ignore" });
      child.on("exit", (code: number | null) => {
        resolve(code === 0);
      });
      child.on("error", () => {
        resolve(false);
      });
    });
  }
}

// Re-export types
export * from "./lsp-types.js";
