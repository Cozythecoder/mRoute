/**
 * MCP (Model Context Protocol) Types
 * Based on the Model Context Protocol specification
 */

// ===== TRANSPORT TYPES =====

export type MCPTransportType = "stdio" | "http" | "websocket" | "sse";

export interface MCPTransportConfig {
  type: MCPTransportType;
  // For stdio transport
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  // For HTTP/WebSocket/SSE transport
  url?: string;
  headers?: Record<string, string>;
  // WebSocket specific
  reconnectInterval?: number;
  maxReconnects?: number;
}

// ===== SERVER TYPES =====

export interface MCPServerConfig {
  id: string;
  name: string;
  description?: string;
  transport: MCPTransportConfig;
  enabled: boolean;
  autoConnect?: boolean;
  auth?: MCPServerAuth;
  timeout?: number;
  maxRetries?: number;
}

export interface MCPServerAuth {
  type: "oauth" | "apiKey" | "bearer" | "basic";
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  scope?: string;
  apiKey?: string;
  username?: string;
  password?: string;
}

export interface MCPServerStatus {
  id: string;
  connected: boolean;
  healthy: boolean;
  lastConnectedAt?: Date;
  lastError?: string;
  latency?: number;
  version?: string;
  capabilities?: MCPServerCapabilities;
}

export interface MCPServerCapabilities {
  tools?: boolean;
  resources?: boolean;
  prompts?: boolean;
  logging?: boolean;
  completions?: boolean;
}

// ===== TOOL TYPES =====

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
  annotations?: {
    title?: string;
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    openWorldHint?: boolean;
  };
}

export interface MCPToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface MCPToolResult {
  content: Array<{
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
    resource?: MCPResource;
  }>;
  isError?: boolean;
  error?: string;
}

// ===== RESOURCE TYPES =====

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
  size?: number;
  metadata?: Record<string, unknown>;
}

export interface MCPResourceContent {
  uri: string;
  mimeType?: string;
  text?: string;
  blob?: string; // base64 encoded
}

export interface MCPResourceTemplate {
  uriTemplate: string;
  name: string;
  description?: string;
  mimeType?: string;
}

// ===== PROMPT TYPES =====

export interface MCPPrompt {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

export interface MCPPromptMessage {
  role: "user" | "assistant" | "system";
  content: {
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
    resource?: MCPResource;
  };
}

export interface MCPPromptResult {
  description?: string;
  messages: MCPPromptMessage[];
}

// ===== ELICITATION TYPES =====

export interface MCPElicitationRequest {
  id: string;
  toolName: string;
  field: string;
  prompt: string;
  description?: string;
  type: "string" | "number" | "boolean" | "select" | "multiselect" | "file" | "secret";
  options?: Array<{ label: string; value: string }>;
  required?: boolean;
  default?: unknown;
  placeholder?: string;
}

export interface MCPElicitationResponse {
  requestId: string;
  value: unknown;
  cancelled?: boolean;
}

// ===== OAUTH TYPES =====

export interface MCPOAuthState {
  serverId: string;
  state: string;
  codeVerifier?: string;
  redirectUri: string;
  createdAt: Date;
}

export interface MCPOAuthToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  tokenType: string;
  scope?: string;
}

// ===== MESSAGE TYPES =====

export type MCPMessage =
  | MCPInitializeMessage
  | MCPInitializedMessage
  | MCPPingMessage
  | MCPPongMessage
  | MCPListToolsMessage
  | MCPToolsListMessage
  | MCPCallToolMessage
  | MCPToolResultMessage
  | MCPListResourcesMessage
  | MCPResourcesListMessage
  | MCPReadResourceMessage
  | MCPResourceContentMessage
  | MCPListPromptsMessage
  | MCPPromptsListMessage
  | MCPGetPromptMessage
  | MCPPromptResultMessage
  | MCPErrorMessage;

export interface MCPBaseMessage {
  jsonrpc: "2.0";
  id?: string | number;
}

export interface MCPInitializeMessage extends MCPBaseMessage {
  method: "initialize";
  params: {
    protocolVersion: string;
    capabilities: MCPServerCapabilities;
    clientInfo: {
      name: string;
      version: string;
    };
  };
}

export interface MCPInitializedMessage extends MCPBaseMessage {
  id: string | number;
  result: {
    protocolVersion: string;
    capabilities: MCPServerCapabilities;
    serverInfo: {
      name: string;
      version: string;
    };
  };
}

export interface MCPPingMessage extends MCPBaseMessage {
  method: "ping";
}

export interface MCPPongMessage extends MCPBaseMessage {
  id: string | number;
  result: Record<string, never>;
}

export interface MCPListToolsMessage extends MCPBaseMessage {
  method: "tools/list";
  params?: { cursor?: string };
}

export interface MCPToolsListMessage extends MCPBaseMessage {
  id: string | number;
  result: {
    tools: MCPTool[];
    nextCursor?: string;
  };
}

export interface MCPCallToolMessage extends MCPBaseMessage {
  method: "tools/call";
  params: MCPToolCall;
}

export interface MCPToolResultMessage extends MCPBaseMessage {
  id: string | number;
  result: MCPToolResult;
}

export interface MCPListResourcesMessage extends MCPBaseMessage {
  method: "resources/list";
  params?: { cursor?: string };
}

export interface MCPResourcesListMessage extends MCPBaseMessage {
  id: string | number;
  result: {
    resources: MCPResource[];
    nextCursor?: string;
  };
}

export interface MCPReadResourceMessage extends MCPBaseMessage {
  method: "resources/read";
  params: { uri: string };
}

export interface MCPResourceContentMessage extends MCPBaseMessage {
  id: string | number;
  result: {
    contents: MCPResourceContent[];
  };
}

export interface MCPListPromptsMessage extends MCPBaseMessage {
  method: "prompts/list";
  params?: { cursor?: string };
}

export interface MCPPromptsListMessage extends MCPBaseMessage {
  id: string | number;
  result: {
    prompts: MCPPrompt[];
    nextCursor?: string;
  };
}

export interface MCPGetPromptMessage extends MCPBaseMessage {
  method: "prompts/get";
  params: {
    name: string;
    arguments?: Record<string, string>;
  };
}

export interface MCPPromptResultMessage extends MCPBaseMessage {
  id: string | number;
  result: MCPPromptResult;
}

export interface MCPErrorMessage extends MCPBaseMessage {
  id?: string | number;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

// ===== ERROR CODES =====

export const MCPErrorCode = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  SERVER_ERROR: -32000,
  // SDK specific errors
  CONNECTION_CLOSED: -32001,
  REQUEST_TIMEOUT: -32002,
  UNSUPPORTED_TRANSPORT: -32003,
  AUTHENTICATION_REQUIRED: -32004,
  AUTHENTICATION_FAILED: -32005,
} as const;

// ===== EVENT TYPES =====

export interface MCPEventMap {
  "server:connected": { serverId: string };
  "server:disconnected": { serverId: string; error?: Error };
  "server:error": { serverId: string; error: Error };
  "server:health_check": { serverId: string; healthy: boolean };
  "tools:changed": { serverId: string; tools: MCPTool[] };
  "resources:changed": { serverId: string; resources: MCPResource[] };
  "prompts:changed": { serverId: string; prompts: MCPPrompt[] };
  "elicit": { serverId: string; request: MCPElicitationRequest };
  "elicit_response": { requestId: string; value: unknown };
}

// ===== CLIENT OPTIONS =====

export interface MCPClientOptions {
  name: string;
  version: string;
  capabilities?: MCPServerCapabilities;
  requestTimeout?: number;
  reconnectInterval?: number;
  maxReconnects?: number;
}

// ===== REGISTRY TYPES =====

export interface MCPRegistry {
  servers: Map<string, MCPServerConfig>;
  tools: Map<string, { serverId: string; tool: MCPTool }>;
  resources: Map<string, { serverId: string; resource: MCPResource }>;
  prompts: Map<string, { serverId: string; prompt: MCPPrompt }>;
}

// ===== TYPE GUARDS =====

export function isMCPToolResult(obj: unknown): obj is MCPToolResult {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "content" in obj &&
    Array.isArray((obj as MCPToolResult).content)
  );
}

export function isMCPElicitationRequest(obj: unknown): obj is MCPElicitationRequest {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "toolName" in obj &&
    "field" in obj &&
    "prompt" in obj &&
    "type" in obj
  );
}

export function isMCPErrorMessage(obj: unknown): obj is MCPErrorMessage {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "error" in obj &&
    typeof (obj as MCPErrorMessage).error === "object" &&
    (obj as MCPErrorMessage).error !== null &&
    "code" in (obj as MCPErrorMessage).error &&
    "message" in (obj as MCPErrorMessage).error
  );
}
