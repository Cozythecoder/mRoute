/**
 * MCP WebSocket Transport - For real-time bidirectional communication
 */

import { BaseTransport } from "./transport.js";
import type { MCPTransportConfig, MCPMessage } from "./types.js";

export class WebSocketTransport extends BaseTransport {
  readonly type = "websocket";
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private messageQueue: MCPMessage[] = [];

  constructor(config: MCPTransportConfig) {
    super(config);
    if (!config.url) {
      throw new Error("WebSocket transport requires a URL");
    }
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    return new Promise((resolve, reject) => {
      try {
        // Convert http(s) to ws(s)
        let wsUrl = this.config.url!;
        wsUrl = wsUrl.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
        wsUrl = new URL("/ws", wsUrl).toString();

        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
          this.setConnected(true);
          this.flushQueue();
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data) as MCPMessage;
            this.handleMessage(message);
          } catch (error) {
            this.emit("parse_error", event.data, error);
          }
        };

        this.ws.onerror = (error) => {
          this.handleError(new Error("WebSocket error"));
          reject(error);
        };

        this.ws.onclose = () => {
          this.setConnected(false);
          this.attemptReconnect();
        };

      } catch (error) {
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.setConnected(false);
  }

  async send(message: MCPMessage): Promise<void> {
    if (!this.connected || !this.ws) {
      // Queue message if not connected
      this.messageQueue.push(message);
      throw new Error("WebSocket transport not connected");
    }

    this.ws.send(JSON.stringify(message));
  }

  private flushQueue(): void {
    while (this.messageQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const message = this.messageQueue.shift()!;
      this.ws.send(JSON.stringify(message));
    }
  }

  private attemptReconnect(): void {
    const maxReconnects = this.config.maxReconnects ?? 5;
    const interval = this.config.reconnectInterval ?? 5000;

    if (this.reconnectAttempts >= maxReconnects) {
      this.handleError(new Error("Max reconnection attempts reached"));
      return;
    }

    this.reconnectAttempts++;

    this.reconnectTimer = setTimeout(() => {
      this.connect().catch(() => {
        // Reconnection failed, will try again
      });
    }, interval);
  }
}
