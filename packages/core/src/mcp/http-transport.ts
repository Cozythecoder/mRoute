/**
 * MCP HTTP/SSE Transport - For remote MCP servers via HTTP and Server-Sent Events
 */

import { BaseTransport } from "./transport.js";
import type { MCPTransportConfig, MCPMessage } from "./types.js";

// Polyfill for EventSource if not available globally
declare global {
  interface EventSourceInit {
    headers?: Record<string, string>;
  }
}

export class HttpSseTransport extends BaseTransport {
  readonly type = "http";
  private eventSource: EventSource | null = null;
  private messageId = 0;

  constructor(config: MCPTransportConfig) {
    super(config);
    if (!config.url) {
      throw new Error("HTTP transport requires a URL");
    }
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    return new Promise((resolve, reject) => {
      try {
        // Connect to SSE endpoint
        const sseUrl = new URL("/sse", this.config.url).toString();
        this.eventSource = new EventSource(sseUrl, {
          headers: this.config.headers,
        });

        this.eventSource.onopen = () => {
          this.setConnected(true);
          resolve();
        };

        this.eventSource.onerror = (error) => {
          this.handleError(new Error("SSE connection error"));
          reject(error);
        };

        this.eventSource.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data) as MCPMessage;
            this.handleMessage(message);
          } catch (error) {
            this.emit("parse_error", event.data, error);
          }
        };

      } catch (error) {
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.setConnected(false);
  }

  async send(message: MCPMessage): Promise<void> {
    if (!this.connected) {
      throw new Error("HTTP transport not connected");
    }

    const postUrl = new URL("/message", this.config.url).toString();

    const response = await fetch(postUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.config.headers,
      },
      body: JSON.stringify(message),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status} ${response.statusText}`);
    }
  }
}
