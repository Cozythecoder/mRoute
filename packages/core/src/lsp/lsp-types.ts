/**
 * LSP (Language Server Protocol) Types
 * Defines types for managing language servers
 */

import type { ChildProcess } from "node:child_process";
import type { EventEmitter } from "node:events";

/**
 * Supported LSP servers configuration
 */
export interface LSPServerConfig {
  /** Unique identifier for the server */
  id: string;
  /** Display name */
  name: string;
  /** Language identifier (typescript, python, rust, etc.) */
  languageId: string;
  /** File extensions associated with this language */
  fileExtensions: string[];
  /** Command to start the LSP server */
  command: string;
  /** Arguments for the command */
  args?: string[];
  /** Environment variables */
  env?: Record<string, string>;
  /** Working directory for the server */
  cwd?: string;
  /** Whether the server is enabled */
  enabled: boolean;
  /** Auto-start on matching files */
  autoStart: boolean;
  /** Initialization options passed to server */
  initializationOptions?: Record<string, unknown>;
  /** Server-specific settings */
  settings?: Record<string, unknown>;
}

/**
 * Predefined LSP server configurations for common languages
 */
export const DefaultLSPServers: Record<string, Omit<LSPServerConfig, "id" | "enabled" | "autoStart">> = {
  typescript: {
    name: "TypeScript Language Server",
    languageId: "typescript",
    fileExtensions: [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"],
    command: "typescript-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  python: {
    name: "Python Language Server (pylsp)",
    languageId: "python",
    fileExtensions: [".py", ".pyw", ".pyi"],
    command: "pylsp",
    initializationOptions: {},
  },
  pyright: {
    name: "Pyright Language Server",
    languageId: "python",
    fileExtensions: [".py", ".pyw", ".pyi"],
    command: "pyright-langserver",
    args: ["--stdio"],
    initializationOptions: {},
  },
  rust: {
    name: "Rust Analyzer",
    languageId: "rust",
    fileExtensions: [".rs"],
    command: "rust-analyzer",
    initializationOptions: {},
  },
  go: {
    name: "Go Language Server (gopls)",
    languageId: "go",
    fileExtensions: [".go"],
    command: "gopls",
    initializationOptions: {},
  },
  json: {
    name: "JSON Language Server",
    languageId: "json",
    fileExtensions: [".json"],
    command: "vscode-json-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  css: {
    name: "CSS Language Server",
    languageId: "css",
    fileExtensions: [".css", ".scss", ".less"],
    command: "vscode-css-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  html: {
    name: "HTML Language Server",
    languageId: "html",
    fileExtensions: [".html", ".htm"],
    command: "vscode-html-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  lua: {
    name: "Lua Language Server",
    languageId: "lua",
    fileExtensions: [".lua"],
    command: "lua-language-server",
    initializationOptions: {},
  },
  vim: {
    name: "Vim Language Server",
    languageId: "vim",
    fileExtensions: [".vim", ".vimrc"],
    command: "vim-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  yaml: {
    name: "YAML Language Server",
    languageId: "yaml",
    fileExtensions: [".yaml", ".yml"],
    command: "yaml-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  dockerfile: {
    name: "Dockerfile Language Server",
    languageId: "dockerfile",
    fileExtensions: ["Dockerfile", ".dockerfile"],
    command: "docker-langserver",
    args: ["--stdio"],
    initializationOptions: {},
  },
  bash: {
    name: "Bash Language Server",
    languageId: "bash",
    fileExtensions: [".sh", ".bash", ".zsh"],
    command: "bash-language-server",
    args: ["start"],
    initializationOptions: {},
  },
  graphql: {
    name: "GraphQL Language Server",
    languageId: "graphql",
    fileExtensions: [".graphql", ".gql"],
    command: "graphql-lsp",
    args: ["server", "-m", "stream"],
    initializationOptions: {},
  },
  svelte: {
    name: "Svelte Language Server",
    languageId: "svelte",
    fileExtensions: [".svelte"],
    command: "svelteserver",
    args: ["--stdio"],
    initializationOptions: {},
  },
  vue: {
    name: "Vue Language Server (vls)",
    languageId: "vue",
    fileExtensions: [".vue"],
    command: "vls",
    args: ["--stdio"],
    initializationOptions: {},
  },
  elm: {
    name: "Elm Language Server",
    languageId: "elm",
    fileExtensions: [".elm"],
    command: "elm-language-server",
    args: ["--stdio"],
    initializationOptions: {},
  },
  haskell: {
    name: "Haskell Language Server",
    languageId: "haskell",
    fileExtensions: [".hs", ".lhs"],
    command: "haskell-language-server-wrapper",
    args: ["--lsp"],
    initializationOptions: {},
  },
  clojure: {
    name: "Clojure Language Server (clojure-lsp)",
    languageId: "clojure",
    fileExtensions: [".clj", ".cljs", ".cljc", ".edn"],
    command: "clojure-lsp",
    initializationOptions: {},
  },
};

/**
 * LSP Message types (JSON-RPC 2.0)
 */
export interface LSPMessage {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: LSPError;
}

/**
 * LSP Error object
 */
export interface LSPError {
  code: number;
  message: string;
  data?: unknown;
}

/**
 * LSP Server capabilities
 */
export interface ServerCapabilities {
  textDocumentSync?: number | { openClose?: boolean; change?: number; willSave?: boolean };
  hoverProvider?: boolean;
  completionProvider?: {
    resolveProvider?: boolean;
    triggerCharacters?: string[];
  };
  signatureHelpProvider?: {
    triggerCharacters?: string[];
  };
  definitionProvider?: boolean;
  typeDefinitionProvider?: boolean;
  implementationProvider?: boolean;
  referencesProvider?: boolean;
  documentHighlightProvider?: boolean;
  documentSymbolProvider?: boolean;
  codeActionProvider?: boolean | { codeActionKinds?: string[] };
  codeLensProvider?: { resolveProvider?: boolean };
  formattingProvider?: boolean;
  rangeFormattingProvider?: boolean;
  documentOnTypeFormattingProvider?: {
    firstTriggerCharacter: string;
    moreTriggerCharacter?: string[];
  };
  renameProvider?: boolean | { prepareProvider?: boolean };
  documentLinkProvider?: { resolveProvider?: boolean };
  colorProvider?: boolean;
  foldingRangeProvider?: boolean;
  executeCommandProvider?: { commands: string[] };
  selectionRangeProvider?: boolean;
  semanticTokensProvider?: unknown;
  inlayHintProvider?: boolean;
  workspaceSymbolProvider?: boolean;
  workspace?: {
    workspaceFolders?: { supported?: boolean; changeNotifications?: boolean };
    fileOperations?: unknown;
  };
  experimental?: unknown;
}

/**
 * LSP Server information
 */
export interface ServerInfo {
  name: string;
  version?: string;
}

/**
 * Initialize result
 */
export interface InitializeResult {
  capabilities: ServerCapabilities;
  serverInfo?: ServerInfo;
}

/**
 * Text document item
 */
export interface TextDocumentItem {
  uri: string;
  languageId: string;
  version: number;
  text: string;
}

/**
 * Text document identifier
 */
export interface TextDocumentIdentifier {
  uri: string;
}

/**
 * Versioned text document identifier
 */
export interface VersionedTextDocumentIdentifier extends TextDocumentIdentifier {
  version: number;
}

/**
 * Text document position params
 */
export interface TextDocumentPositionParams {
  textDocument: TextDocumentIdentifier;
  position: Position;
}

/**
 * Position in a document
 */
export interface Position {
  line: number;
  character: number;
}

/**
 * Range in a document
 */
export interface Range {
  start: Position;
  end: Position;
}

/**
 * Location (file + range)
 */
export interface Location {
  uri: string;
  range: Range;
}

/**
 * Diagnostic severity
 */
export enum DiagnosticSeverity {
  Error = 1,
  Warning = 2,
  Information = 3,
  Hint = 4,
}

/**
 * Diagnostic object
 */
export interface Diagnostic {
  range: Range;
  severity?: DiagnosticSeverity;
  code?: string | number;
  codeDescription?: { href: string };
  source?: string;
  message: string;
  tags?: number[];
  relatedInformation?: DiagnosticRelatedInformation[];
}

/**
 * Diagnostic related information
 */
export interface DiagnosticRelatedInformation {
  location: Location;
  message: string;
}

/**
 * Publish diagnostics params
 */
export interface PublishDiagnosticsParams {
  uri: string;
  version?: number;
  diagnostics: Diagnostic[];
}

/**
 * Hover result
 */
export interface Hover {
  contents: string | { language: string; value: string } | Array<string | { language: string; value: string }>;
  range?: Range;
}

/**
 * Markup kind for documentation
 */
export enum MarkupKind {
  PlainText = "plaintext",
  Markdown = "markdown",
}

/**
 * Markup content
 */
export interface MarkupContent {
  kind: MarkupKind;
  value: string;
}

/**
 * LSP Server state
 */
export interface LSPServerState {
  config: LSPServerConfig;
  process?: ChildProcess;
  capabilities?: ServerCapabilities;
  initialized: boolean;
  initializing: boolean;
  pendingRequests: Map<number | string, { resolve: (value: unknown) => void; reject: (error: Error) => void }>;
  messageBuffer: string;
  nextRequestId: number;
  documents: Map<string, TextDocumentItem>;
  diagnostics: Map<string, Diagnostic[]>;
}

/**
 * LSP Server status for external consumption
 */
export interface LSPServerStatus {
  id: string;
  name: string;
  languageId: string;
  enabled: boolean;
  running: boolean;
  initialized: boolean;
  capabilities?: ServerCapabilities;
  documentCount: number;
  pendingRequestCount: number;
}

/**
 * LSP Manager options
 */
export interface LSPManagerOptions {
  /** Path to config file */
  configPath?: string;
  /** Request timeout in milliseconds */
  requestTimeout?: number;
}

/**
 * LSP Manager events
 */
export interface LSPManagerEvents {
  "server:started": { serverId: string; pid: number };
  "server:stopped": { serverId: string; code: number | null };
  "server:error": { serverId: string; error: Error };
  "server:initialized": { serverId: string; capabilities: ServerCapabilities };
  "diagnostics:received": { serverId: string; uri: string; diagnostics: Diagnostic[] };
  "message:received": { serverId: string; message: LSPMessage };
  "message:sent": { serverId: string; message: LSPMessage };
}

/**
 * LSP Request methods
 */
export type LSPRequestMethod =
  | "initialize"
  | "shutdown"
  | "textDocument/hover"
  | "textDocument/definition"
  | "textDocument/references"
  | "textDocument/completion"
  | "textDocument/documentSymbol"
  | "textDocument/codeAction"
  | "textDocument/formatting"
  | "textDocument/rangeFormatting"
  | "textDocument/rename"
  | "textDocument/prepareRename"
  | "textDocument/signatureHelp"
  | "textDocument/implementation"
  | "textDocument/typeDefinition"
  | "textDocument/documentHighlight"
  | "textDocument/codeLens"
  | "textDocument/foldingRange"
  | "textDocument/selectionRange"
  | "textDocument/semanticTokens/full"
  | "textDocument/semanticTokens/range"
  | "textDocument/inlayHint"
  | "workspace/symbol"
  | "workspace/executeCommand";

/**
 * LSP Notification methods
 */
export type LSPNotificationMethod =
  | "initialized"
  | "exit"
  | "textDocument/didOpen"
  | "textDocument/didChange"
  | "textDocument/didClose"
  | "textDocument/didSave"
  | "textDocument/willSave"
  | "textDocument/publishDiagnostics"
  | "workspace/didChangeConfiguration"
  | "workspace/didChangeWatchedFiles"
  | "$/cancelRequest";

/**
 * Initialize params
 */
export interface InitializeParams {
  processId: number | null;
  rootPath?: string | null;
  rootUri: string | null;
  capabilities: ClientCapabilities;
  workspaceFolders?: WorkspaceFolder[] | null;
  initializationOptions?: unknown;
  trace?: "off" | "messages" | "verbose";
}

/**
 * Client capabilities
 */
export interface ClientCapabilities {
  workspace?: {
    applyEdit?: boolean;
    workspaceEdit?: unknown;
    didChangeConfiguration?: { dynamicRegistration?: boolean };
    didChangeWatchedFiles?: { dynamicRegistration?: boolean };
    workspaceFolders?: boolean;
    configuration?: boolean;
    codeLens?: { refreshSupport?: boolean };
    fileOperations?: unknown;
    semanticTokens?: { refreshSupport?: boolean };
    inlayHint?: { refreshSupport?: boolean };
  };
  textDocument?: {
    synchronization?: {
      dynamicRegistration?: boolean;
      willSave?: boolean;
      willSaveWaitUntil?: boolean;
      didSave?: boolean;
    };
    completion?: {
      dynamicRegistration?: boolean;
      completionItem?: {
        snippetSupport?: boolean;
        commitCharactersSupport?: boolean;
        documentationFormat?: MarkupKind[];
        deprecatedSupport?: boolean;
        preselectSupport?: boolean;
        tagSupport?: { valueSet: number[] };
        insertReplaceSupport?: boolean;
        resolveSupport?: { properties: string[] };
        insertTextModeSupport?: { valueSet: number[] };
        labelDetailsSupport?: boolean;
      };
      completionItemKind?: { valueSet?: number[] };
      contextSupport?: boolean;
      insertTextMode?: number;
    };
    hover?: {
      dynamicRegistration?: boolean;
      contentFormat?: MarkupKind[];
    };
    signatureHelp?: {
      dynamicRegistration?: boolean;
      signatureInformation?: {
        documentationFormat?: MarkupKind[];
        activeParameterSupport?: boolean;
        parameterInformation?: { labelOffsetSupport?: boolean };
      };
      contextSupport?: boolean;
    };
    definition?: { dynamicRegistration?: boolean; linkSupport?: boolean };
    typeDefinition?: { dynamicRegistration?: boolean; linkSupport?: boolean };
    implementation?: { dynamicRegistration?: boolean; linkSupport?: boolean };
    references?: { dynamicRegistration?: boolean };
    documentHighlight?: { dynamicRegistration?: boolean };
    documentSymbol?: {
      dynamicRegistration?: boolean;
      symbolKind?: { valueSet?: number[] };
      hierarchicalDocumentSymbolSupport?: boolean;
      tagSupport?: { valueSet: number[] };
      labelSupport?: boolean;
    };
    codeAction?: {
      dynamicRegistration?: boolean;
      codeActionLiteralSupport?: { codeActionKind: { valueSet: string[] } };
      isPreferredSupport?: boolean;
      disabledSupport?: boolean;
      dataSupport?: boolean;
      resolveSupport?: { properties: string[] };
      honorsChangeAnnotations?: boolean;
    };
    codeLens?: { dynamicRegistration?: boolean };
    formatting?: { dynamicRegistration?: boolean };
    rangeFormatting?: { dynamicRegistration?: boolean };
    onTypeFormatting?: { dynamicRegistration?: boolean };
    rename?: {
      dynamicRegistration?: boolean;
      prepareSupport?: boolean;
      prepareSupportDefaultBehavior?: number;
      honorsChangeAnnotations?: boolean;
    };
    documentLink?: { dynamicRegistration?: boolean; tooltipSupport?: boolean };
    colorProvider?: { dynamicRegistration?: boolean };
    foldingRange?: {
      dynamicRegistration?: boolean;
      rangeLimit?: number;
      lineFoldingOnly?: boolean;
      foldingRangeKind?: { valueSet: string[] };
      foldingRange?: { collapsedText?: boolean };
    };
    declaration?: { dynamicRegistration?: boolean; linkSupport?: boolean };
    selectionRange?: { dynamicRegistration?: boolean };
    callHierarchy?: { dynamicRegistration?: boolean };
    semanticTokens?: {
      dynamicRegistration?: boolean;
      requests?: { full?: boolean | { delta?: boolean }; range?: boolean };
      tokenTypes?: string[];
      tokenModifiers?: string[];
      formats?: string[];
      overlappingTokenSupport?: boolean;
      multilineTokenSupport?: boolean;
      serverCancelSupport?: boolean;
      augmentsSyntaxTokens?: boolean;
    };
    linkedEditingRange?: { dynamicRegistration?: boolean };
    inlayHint?: { dynamicRegistration?: boolean };
    typeHierarchy?: { dynamicRegistration?: boolean };
    inlineValue?: { dynamicRegistration?: boolean };
    moniker?: { dynamicRegistration?: boolean };
  };
  window?: {
    workDoneProgress?: boolean;
    showMessage?: { messageActionItem?: { additionalPropertiesSupport?: boolean } };
    showDocument?: { support?: boolean };
  };
  general?: {
    staleRequestSupport?: { cancel: boolean; retryOnContentModified: string[] };
    regularExpressions?: { engine: string; version?: string };
    markdown?: { parser: string; version?: string };
    positionEncodings?: string[];
  };
  experimental?: unknown;
}

/**
 * Workspace folder
 */
export interface WorkspaceFolder {
  uri: string;
  name: string;
}

/**
 * Did open text document params
 */
export interface DidOpenTextDocumentParams {
  textDocument: TextDocumentItem;
}

/**
 * Did change text document params
 */
export interface DidChangeTextDocumentParams {
  textDocument: VersionedTextDocumentIdentifier;
  contentChanges: Array<{ range?: Range; rangeLength?: number; text: string }>;
}

/**
 * Did close text document params
 */
export interface DidCloseTextDocumentParams {
  textDocument: TextDocumentIdentifier;
}

/**
 * Reference context
 */
export interface ReferenceContext {
  includeDeclaration: boolean;
}

/**
 * Reference params
 */
export interface ReferenceParams extends TextDocumentPositionParams {
  context: ReferenceContext;
}

/**
 * Completion item
 */
export interface CompletionItem {
  label: string;
  kind?: number;
  detail?: string;
  documentation?: string | MarkupContent;
  deprecated?: boolean;
  preselect?: boolean;
  sortText?: string;
  filterText?: string;
  insertText?: string;
  insertTextFormat?: number;
  textEdit?: TextEdit;
  additionalTextEdits?: TextEdit[];
  commitCharacters?: string[];
  command?: Command;
  data?: unknown;
}

/**
 * Text edit
 */
export interface TextEdit {
  range: Range;
  newText: string;
}

/**
 * Command
 */
export interface Command {
  title: string;
  command: string;
  arguments?: unknown[];
}

/**
 * Completion list
 */
export interface CompletionList {
  isIncomplete: boolean;
  items: CompletionItem[];
}

/**
 * Document symbol
 */
export interface DocumentSymbol {
  name: string;
  detail?: string;
  kind: number;
  deprecated?: boolean;
  range: Range;
  selectionRange: Range;
  children?: DocumentSymbol[];
}

/**
 * Symbol kind
 */
export enum SymbolKind {
  File = 1,
  Module = 2,
  Namespace = 3,
  Package = 4,
  Class = 5,
  Method = 6,
  Property = 7,
  Field = 8,
  Constructor = 9,
  Enum = 10,
  Interface = 11,
  Function = 12,
  Variable = 13,
  Constant = 14,
  String = 15,
  Number = 16,
  Boolean = 17,
  Array = 18,
  Object = 19,
  Key = 20,
  Null = 21,
  EnumMember = 22,
  Struct = 23,
  Event = 24,
  Operator = 25,
  TypeParameter = 26,
}

/**
 * Code action
 */
export interface CodeAction {
  title: string;
  kind?: string;
  diagnostics?: Diagnostic[];
  isPreferred?: boolean;
  edit?: WorkspaceEdit;
  command?: Command;
  disabled?: { reason: string };
  data?: unknown;
}

/**
 * Workspace edit
 */
export interface WorkspaceEdit {
  changes?: Record<string, TextEdit[]>;
  documentChanges?: unknown[];
  changeAnnotations?: Record<string, unknown>;
}

/**
 * Code action params
 */
export interface CodeActionParams {
  textDocument: TextDocumentIdentifier;
  range: Range;
  context: CodeActionContext;
}

/**
 * Code action context
 */
export interface CodeActionContext {
  diagnostics: Diagnostic[];
  only?: string[];
  triggerKind?: number;
}
