/**
 * MCP Transport - Base transport interface and implementations
 * Supports stdio, HTTP/SSE, and WebSocket transports
 */

import { EventEmitter } from "node:events";
import type { MCPTransportConfig, MCPMessage } from "./types.js";

export interface MCPTransport extends EventEmitter {
  readonly type: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(message: MCPMessage): Promise<void>;
  isConnected(): boolean;
}

export abstract class BaseTransport extends EventEmitter implements MCPTransport {
  abstract readonly type: string;
  protected connected = false;
  protected config: MCPTransportConfig;

  constructor(config: MCPTransportConfig) {
    super();
    this.config = config;
  }

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract send(message: MCPMessage): Promise<void>;

  isConnected(): boolean {
    return this.connected;
  }

  protected setConnected(value: boolean): void {
    this.connected = value;
    this.emit(value ? "connected" : "disconnected");
  }

  protected handleError(error: Error): void {
    this.emit("error", error);
  }

  protected handleMessage(message: MCPMessage): void {
    this.emit("message", message);
  }
}
