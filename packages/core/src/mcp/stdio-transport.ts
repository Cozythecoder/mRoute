/**
 * MCP Stdio Transport - For local MCP servers via stdio
 */

import { spawn, type ChildProcess } from "node:child_process";
import { BaseTransport } from "./transport.js";
import type { MCPTransportConfig, MCPMessage } from "./types.js";

export class StdioTransport extends BaseTransport {
  readonly type = "stdio";
  private process: ChildProcess | null = null;
  private buffer = "";
  private messageQueue: MCPMessage[] = [];
  private flushInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: MCPTransportConfig) {
    super(config);
    if (!config.command) {
      throw new Error("Stdio transport requires a command");
    }
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    const { command, args = [], env, cwd } = this.config;

    return new Promise((resolve, reject) => {
      try {
        this.process = spawn(command!, args, {
          env: { ...process.env, ...env },
          cwd,
          stdio: ["pipe", "pipe", "pipe"],
        });

        // Handle stdout
        this.process.stdout?.on("data", (data: Buffer) => {
          this.buffer += data.toString("utf8");
          this.processBuffer();
        });

        // Handle stderr
        this.process.stderr?.on("data", (data: Buffer) => {
          this.emit("stderr", data.toString("utf8"));
        });

        // Handle process exit
        this.process.on("exit", (code) => {
          this.setConnected(false);
          if (code !== 0 && code !== null) {
            this.handleError(new Error(`Process exited with code ${code}`));
          }
        });

        this.process.on("error", (error) => {
          this.handleError(error);
          reject(error);
        });

        // Wait a bit for process to start
        setTimeout(() => {
          this.setConnected(true);
          resolve();
        }, 100);

      } catch (error) {
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }

    if (this.process) {
      this.process.kill("SIGTERM");
      this.process = null;
    }

    this.setConnected(false);
  }

  async send(message: MCPMessage): Promise<void> {
    if (!this.process?.stdin?.writable) {
      throw new Error("Stdio transport not connected");
    }

    const data = JSON.stringify(message);
    this.process.stdin.write(data + "\n");
  }

  private processBuffer(): void {
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() || ""; // Keep incomplete line in buffer

    for (const line of lines) {
      if (line.trim()) {
        try {
          const message = JSON.parse(line) as MCPMessage;
          this.handleMessage(message);
        } catch (error) {
          this.emit("parse_error", line, error);
        }
      }
    }
  }
}
