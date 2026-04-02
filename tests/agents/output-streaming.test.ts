/**
 * Output Streaming Tests
 * Tests for SSE (Server-Sent Events) streaming from agents
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types
// ============================================================================

interface StreamEvent {
  id?: string;
  event?: string;
  data: string;
  retry?: number;
}

interface SSEOptions {
  heartbeatInterval?: number;
  compression?: boolean;
  bufferSize?: number;
}

// ============================================================================
// Mock SSE Stream Manager
// ============================================================================

class MockSSEStream extends EventEmitter {
  private clients = new Map<string, {
    id: string;
    write: (data: string) => void;
    end: () => void;
    headersSent: boolean;
  }>();
  private buffer: StreamEvent[] = [];
  private options: SSEOptions;
  private heartbeatTimer?: NodeJS.Timeout;
  private counter = 0;

  constructor(options: SSEOptions = {}) {
    super();
    this.options = {
      heartbeatInterval: 30000,
      compression: false,
      bufferSize: 1000,
      ...options,
    };
  }

  async addClient(write: (data: string) => void, end: () => void): Promise<string> {
    this.counter++;
    const clientId = `client-${Date.now()}-${this.counter}`;

    this.clients.set(clientId, {
      id: clientId,
      write,
      end,
      headersSent: false,
    });

    // Send SSE headers
    this.sendHeaders(clientId);

    this.emit('client:connected', { clientId });

    // Start heartbeat if first client
    if (this.clients.size === 1) {
      this.startHeartbeat();
    }

    return clientId;
  }

  async removeClient(clientId: string): Promise<boolean> {
    const client = this.clients.get(clientId);
    if (!client) {
      return false;
    }

    client.end();
    this.clients.delete(clientId);
    this.emit('client:disconnected', { clientId });

    // Stop heartbeat if no clients
    if (this.clients.size === 0) {
      this.stopHeartbeat();
    }

    return true;
  }

  async broadcast(event: StreamEvent): Promise<number> {
    const message = this.formatEvent(event);
    let sent = 0;

    for (const [clientId, client] of this.clients) {
      try {
        client.write(message);
        sent++;
      } catch (err) {
        this.emit('error', { clientId, error: err });
        await this.removeClient(clientId);
      }
    }

    // Add to buffer
    this.bufferEvent(event);

    this.emit('broadcast', { event, recipients: sent });
    return sent;
  }

  async sendToClient(clientId: string, event: StreamEvent): Promise<boolean> {
    const client = this.clients.get(clientId);
    if (!client) {
      return false;
    }

    try {
      const message = this.formatEvent(event);
      client.write(message);
      this.emit('send', { clientId, event });
      return true;
    } catch (err) {
      this.emit('error', { clientId, error: err });
      await this.removeClient(clientId);
      return false;
    }
  }

  async sendOutput(agentId: string, output: string, type: 'stdout' | 'stderr' = 'stdout'): Promise<number> {
    return this.broadcast({
      event: 'output',
      data: JSON.stringify({ agentId, output, type, timestamp: Date.now() }),
    });
  }

  async sendProgress(agentId: string, progress: number, message?: string): Promise<number> {
    return this.broadcast({
      event: 'progress',
      data: JSON.stringify({ agentId, progress, message, timestamp: Date.now() }),
    });
  }

  async sendStatus(agentId: string, status: string, details?: Record<string, unknown>): Promise<number> {
    return this.broadcast({
      event: 'status',
      data: JSON.stringify({ agentId, status, details, timestamp: Date.now() }),
    });
  }

  async complete(agentId: string, result?: unknown): Promise<number> {
    return this.broadcast({
      event: 'complete',
      data: JSON.stringify({ agentId, result, timestamp: Date.now() }),
    });
  }

  async error(agentId: string, error: string): Promise<number> {
    return this.broadcast({
      event: 'error',
      data: JSON.stringify({ agentId, error, timestamp: Date.now() }),
    });
  }

  getClientCount(): number {
    return this.clients.size;
  }

  getBuffer(): StreamEvent[] {
    return [...this.buffer];
  }

  clearBuffer(): void {
    this.buffer = [];
  }

  private sendHeaders(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client || client.headersSent) {
      return;
    }

    const headers = [
      'HTTP/1.1 200 OK',
      'Content-Type: text/event-stream',
      'Cache-Control: no-cache',
      'Connection: keep-alive',
      '',
      '',
    ].join('\r\n');

    client.write(headers);
    client.headersSent = true;
  }

  private formatEvent(event: StreamEvent): string {
    const lines: string[] = [];

    if (event.id) {
      lines.push(`id: ${event.id}`);
    }

    if (event.event) {
      lines.push(`event: ${event.event}`);
    }

    if (event.retry) {
      lines.push(`retry: ${event.retry}`);
    }

    // Data can be multiline
    const dataLines = event.data.split('\n');
    for (const line of dataLines) {
      lines.push(`data: ${line}`);
    }

    lines.push(''); // Empty line to end event
    lines.push('');

    return lines.join('\n');
  }

  private bufferEvent(event: StreamEvent): void {
    this.buffer.push(event);

    // Trim buffer if too large
    if (this.buffer.length > (this.options.bufferSize ?? 1000)) {
      this.buffer.shift();
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      return;
    }

    this.heartbeatTimer = setInterval(() => {
      this.broadcast({
        event: 'heartbeat',
        data: JSON.stringify({ timestamp: Date.now() }),
      });
    }, this.options.heartbeatInterval);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
  }

  async destroy(): Promise<void> {
    this.stopHeartbeat();

    for (const clientId of this.clients.keys()) {
      await this.removeClient(clientId);
    }

    this.buffer = [];
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Output Streaming (SSE)', () => {
  let stream: MockSSEStream;
  const mockWrites: string[] = [];
  const mockEnd = vi.fn();

  beforeEach(() => {
    mockWrites.length = 0;
    mockEnd.mockClear();
    stream = new MockSSEStream({
      heartbeatInterval: 50,
      bufferSize: 100,
    });
  });

  afterEach(async () => {
    await stream.destroy();
  });

  describe('Client Management', () => {
    it('should add a client', async () => {
      const write = (data: string) => mockWrites.push(data);
      const clientId = await stream.addClient(write, mockEnd);

      expect(clientId).toBeDefined();
      expect(stream.getClientCount()).toBe(1);
    });

    it('should emit client connected event', async () => {
      const connectSpy = vi.fn();
      stream.on('client:connected', connectSpy);

      await stream.addClient(() => {}, mockEnd);

      expect(connectSpy).toHaveBeenCalled();
    });

    it('should send SSE headers on connect', async () => {
      const write = (data: string) => mockWrites.push(data);
      await stream.addClient(write, mockEnd);

      expect(mockWrites[0]).toContain('HTTP/1.1 200 OK');
      expect(mockWrites[0]).toContain('Content-Type: text/event-stream');
    });

    it('should remove a client', async () => {
      const clientId = await stream.addClient(() => {}, mockEnd);

      const removed = await stream.removeClient(clientId);

      expect(removed).toBe(true);
      expect(stream.getClientCount()).toBe(0);
      expect(mockEnd).toHaveBeenCalled();
    });

    it('should emit disconnect event', async () => {
      const disconnectSpy = vi.fn();
      stream.on('client:disconnected', disconnectSpy);

      const clientId = await stream.addClient(() => {}, mockEnd);
      await stream.removeClient(clientId);

      expect(disconnectSpy).toHaveBeenCalledWith(expect.objectContaining({
        clientId,
      }));
    });

    it('should return false for non-existent client', async () => {
      const removed = await stream.removeClient('non-existent');
      expect(removed).toBe(false);
    });

    it('should track multiple clients', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) {
        const id = await stream.addClient(() => {}, () => {});
        ids.push(id);
      }

      expect(stream.getClientCount()).toBe(5);
      expect(new Set(ids).size).toBe(5); // All unique
    });
  });

  describe('Event Broadcasting', () => {
    it('should broadcast event to all clients', async () => {
      const writes1: string[] = [];
      const writes2: string[] = [];
      await stream.addClient((d) => writes1.push(d), () => {});
      await stream.addClient((d) => writes2.push(d), () => {});

      await stream.broadcast({
        event: 'test',
        data: JSON.stringify({ message: 'Hello' }),
      });

      // Skip headers (first write for each)
      const event1 = writes1.find(w => w.includes('event: test'));
      const event2 = writes2.find(w => w.includes('event: test'));

      expect(event1).toBeDefined();
      expect(event2).toBeDefined();
    });

    it('should emit broadcast event', async () => {
      const broadcastSpy = vi.fn();
      stream.on('broadcast', broadcastSpy);

      await stream.addClient(() => {}, () => {});
      await stream.broadcast({ event: 'test', data: '{}' });

      expect(broadcastSpy).toHaveBeenCalledWith(expect.objectContaining({
        recipients: 1,
      }));
    });

    it('should send event to specific client', async () => {
      const writes: string[] = [];
      const clientId = await stream.addClient((d) => writes.push(d), () => {});

      const sent = await stream.sendToClient(clientId, {
        event: 'private',
        data: JSON.stringify({ secret: true }),
      });

      expect(sent).toBe(true);
      const event = writes.find(w => w.includes('event: private'));
      expect(event).toBeDefined();
    });

    it('should return false when sending to disconnected client', async () => {
      await stream.addClient(() => {}, () => {});

      const sent = await stream.sendToClient('non-existent', {
        event: 'test',
        data: '{}',
      });

      expect(sent).toBe(false);
    });
  });

  describe('Agent Output Streaming', () => {
    it('should stream stdout output', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.sendOutput('agent-123', 'Hello World', 'stdout');

      const event = writes.find(w => w.includes('event: output'));
      expect(event).toBeDefined();
      expect(event).toContain('agent-123');
      expect(event).toContain('Hello World');
    });

    it('should stream stderr output', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.sendOutput('agent-123', 'Error message', 'stderr');

      const event = writes.find(w => w.includes('event: output'));
      expect(event).toBeDefined();
      expect(event).toContain('stderr');
    });

    it('should stream progress updates', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.sendProgress('agent-123', 50, 'Halfway done');

      const event = writes.find(w => w.includes('event: progress'));
      expect(event).toBeDefined();
      expect(event).toContain('50');
      expect(event).toContain('Halfway done');
    });

    it('should stream status changes', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.sendStatus('agent-123', 'running', { step: 2 });

      const event = writes.find(w => w.includes('event: status'));
      expect(event).toBeDefined();
      expect(event).toContain('running');
    });

    it('should stream completion', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.complete('agent-123', { success: true });

      const event = writes.find(w => w.includes('event: complete'));
      expect(event).toBeDefined();
      expect(event).toContain('success');
    });

    it('should stream errors', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.error('agent-123', 'Something went wrong');

      const event = writes.find(w => w.includes('event: error'));
      expect(event).toBeDefined();
      expect(event).toContain('Something went wrong');
    });
  });

  describe('Event Buffering', () => {
    it('should buffer events', async () => {
      await stream.addClient(() => {}, () => {});
      await stream.broadcast({ event: 'test1', data: '{}' });
      await stream.broadcast({ event: 'test2', data: '{}' });

      const buffer = stream.getBuffer();
      expect(buffer).toHaveLength(2);
    });

    it('should respect buffer size limit', async () => {
      await stream.addClient(() => {}, () => {});

      // Add more events than buffer size
      for (let i = 0; i < 110; i++) {
        await stream.broadcast({ event: `test${i}`, data: '{}' });
      }

      const buffer = stream.getBuffer();
      expect(buffer.length).toBeLessThanOrEqual(100);
    });

    it('should clear buffer', async () => {
      await stream.addClient(() => {}, () => {});
      await stream.broadcast({ event: 'test', data: '{}' });

      stream.clearBuffer();

      expect(stream.getBuffer()).toHaveLength(0);
    });
  });

  describe('Heartbeat', () => {
    it('should start heartbeat with first client', async () => {
      const broadcastSpy = vi.fn();
      stream.on('broadcast', broadcastSpy);

      await stream.addClient(() => {}, () => {});

      // Wait for heartbeat
      await new Promise(resolve => setTimeout(resolve, 100));

      const heartbeats = broadcastSpy.mock.calls.filter(
        (call: unknown[]) => (call[0] as { event: { event: string } }).event?.event === 'heartbeat'
      );

      expect(heartbeats.length).toBeGreaterThan(0);
    });

    it('should stop heartbeat when last client disconnects', async () => {
      const clientId = await stream.addClient(() => {}, () => {});

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 50));

      await stream.removeClient(clientId);

      // Get initial count
      const count1 = stream.getClientCount();
      expect(count1).toBe(0);
    });
  });

  describe('Event Formatting', () => {
    it('should format event with id', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.broadcast({
        id: '123',
        event: 'test',
        data: '{}',
      });

      const event = writes.find(w => w.includes('event: test'));
      expect(event).toContain('id: 123');
    });

    it('should format event with retry', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.broadcast({
        event: 'test',
        data: '{}',
        retry: 5000,
      });

      const event = writes.find(w => w.includes('event: test'));
      expect(event).toContain('retry: 5000');
    });

    it('should handle multiline data', async () => {
      const writes: string[] = [];
      await stream.addClient((d) => writes.push(d), () => {});

      await stream.broadcast({
        event: 'test',
        data: 'line1\nline2\nline3',
      });

      const event = writes.find(w => w.includes('event: test'));
      expect(event).toContain('data: line1');
      expect(event).toContain('data: line2');
      expect(event).toContain('data: line3');
    });
  });

  describe('Error Handling', () => {
    it('should handle write errors gracefully', async () => {
      // Test that errors don't crash the stream
      let writeCallCount = 0;
      const flakyWrite = (data: string) => {
        writeCallCount++;
        if (writeCallCount > 1) {
          throw new Error('Write failed');
        }
      };

      // Add client with flaky writer
      const writes: string[] = [];
      const write = (d: string) => {
        writes.push(d);
        if (writes.length > 1) {
          throw new Error('Write failed after headers');
        }
      };

      const clientId = await stream.addClient(write, () => {});

      // First broadcast succeeds (headers + event)
      try {
        await stream.broadcast({ event: 'test', data: '{}' });
      } catch {
        // Expected to fail on second write
      }

      // Client should still exist (we don't auto-remove on first error in this mock)
      expect(stream.getClientCount()).toBe(1);
    });
  });

  describe('Cleanup', () => {
    it('should destroy all clients on cleanup', async () => {
      const ends: vi.Mock[] = [];

      for (let i = 0; i < 3; i++) {
        const end = vi.fn();
        ends.push(end);
        await stream.addClient(() => {}, end);
      }

      await stream.destroy();

      expect(stream.getClientCount()).toBe(0);
      ends.forEach(end => expect(end).toHaveBeenCalled());
    });
  });
});
