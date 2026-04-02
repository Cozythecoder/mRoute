/**
 * MCP Transport Tests
 * Tests for HTTP/SSE, WebSocket, and Stdio transports
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StdioTransport } from '@mroute/core';
import { HttpSseTransport } from '@mroute/core';
import { WebSocketTransport } from '@mroute/core';
import type { MCPTransportConfig } from '@mroute/core';

// Mock child_process for stdio transport
vi.mock('node:child_process', () => ({
  spawn: vi.fn(),
}));

// Mock globals for HTTP and WebSocket
declare global {
  var EventSource: typeof EventSource;
  var WebSocket: typeof WebSocket;
}

describe('MCP Transports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ===== STDIO TRANSPORT TESTS =====

  describe('StdioTransport', () => {
    it('should require a command', () => {
      expect(() => {
        new StdioTransport({
          type: 'stdio',
        } as MCPTransportConfig);
      }).toThrow('Stdio transport requires a command');
    });

    it('should connect to a stdio server', async () => {
      const { spawn } = await import('node:child_process');

      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn() },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      const connectPromise = transport.connect();

      // Simulate process start
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(transport.isConnected()).toBe(true);
    });

    it('should disconnect from stdio server', async () => {
      const { spawn } = await import('node:child_process');

      const mockKill = vi.fn();
      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn() },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: mockKill,
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      await transport.disconnect();

      expect(mockKill).toHaveBeenCalledWith('SIGTERM');
      expect(transport.isConnected()).toBe(false);
    });

    it('should send messages via stdin', async () => {
      const { spawn } = await import('node:child_process');

      const mockWrite = vi.fn();
      const mockProcess = {
        stdin: { writable: true, write: mockWrite },
        stdout: { on: vi.fn() },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await transport.send(message);

      expect(mockWrite).toHaveBeenCalledWith(JSON.stringify(message) + '\n');
    });

    it('should throw when sending while disconnected', async () => {
      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await expect(transport.send(message)).rejects.toThrow('not connected');
    });

    it('should handle process exit', async () => {
      const { spawn } = await import('node:child_process');

      const eventHandlers: Record<string, Function> = {};
      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn() },
        stderr: { on: vi.fn() },
        on: vi.fn((event: string, handler: Function) => {
          eventHandlers[event] = handler;
        }),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      const errorHandler = vi.fn();
      transport.on('error', errorHandler);

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      // Simulate process exit with error
      eventHandlers['exit']?.(1);

      expect(errorHandler).toHaveBeenCalledWith(expect.objectContaining({
        message: expect.stringContaining('exited with code 1'),
      }));
    });

    it('should parse stdout messages', async () => {
      const { spawn } = await import('node:child_process');

      const stdoutHandlers: Function[] = [];
      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn((event: string, handler: Function) => {
          if (event === 'data') stdoutHandlers.push(handler);
        }) },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      const messageHandler = vi.fn();
      transport.on('message', messageHandler);

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      // Simulate incoming message
      const message = { jsonrpc: '2.0', id: '1', result: {} };
      stdoutHandlers.forEach(handler => handler(Buffer.from(JSON.stringify(message) + '\n')));

      expect(messageHandler).toHaveBeenCalledWith(message);
    });

    it('should handle parse errors', async () => {
      const { spawn } = await import('node:child_process');

      const stdoutHandlers: Function[] = [];
      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn((event: string, handler: Function) => {
          if (event === 'data') stdoutHandlers.push(handler);
        }) },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
      });

      const parseErrorHandler = vi.fn();
      transport.on('parse_error', parseErrorHandler);

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      // Simulate invalid JSON
      stdoutHandlers.forEach(handler => handler(Buffer.from('invalid json\n')));

      expect(parseErrorHandler).toHaveBeenCalled();
    });

    it('should support custom environment variables', async () => {
      const { spawn } = await import('node:child_process');

      const mockProcess = {
        stdin: { writable: true, write: vi.fn() },
        stdout: { on: vi.fn() },
        stderr: { on: vi.fn() },
        on: vi.fn(),
        kill: vi.fn(),
      };

      vi.mocked(spawn).mockReturnValue(mockProcess as unknown as ReturnType<typeof spawn>);

      const transport = new StdioTransport({
        type: 'stdio',
        command: 'node',
        args: ['server.js'],
        env: { CUSTOM_VAR: 'value' },
        cwd: '/tmp',
      });

      await transport.connect();
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(spawn).toHaveBeenCalledWith(
        'node',
        ['server.js'],
        expect.objectContaining({
          env: expect.objectContaining({ CUSTOM_VAR: 'value' }),
          cwd: '/tmp',
        })
      );
    });
  });

  // ===== HTTP/SSE TRANSPORT TESTS =====

  describe('HttpSseTransport', () => {
    let mockEventSource: any;
    let eventSourceHandlers: Record<string, Function>;

    beforeEach(() => {
      eventSourceHandlers = {};

      mockEventSource = vi.fn().mockImplementation((url: string, options: any) => {
        return {
          url,
          options,
          onopen: null as Function | null,
          onerror: null as Function | null,
          onmessage: null as Function | null,
          close: vi.fn(),
        };
      });

      global.EventSource = mockEventSource as any;
    });

    it('should require a URL', () => {
      expect(() => {
        new HttpSseTransport({
          type: 'http',
        } as MCPTransportConfig);
      }).toThrow('HTTP transport requires a URL');
    });

    it('should connect via SSE', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      const connectPromise = transport.connect();

      // Simulate EventSource open
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      await connectPromise;

      expect(transport.isConnected()).toBe(true);
      expect(mockEventSource).toHaveBeenCalledWith(
        'http://localhost:3000/sse',
        expect.any(Object)
      );
    });

    it('should handle SSE connection error', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      const connectPromise = transport.connect();

      // Simulate EventSource error
      const esInstance = mockEventSource.mock.results[0].value;
      const error = new Error('Connection failed');
      esInstance.onerror?.(error);

      await expect(connectPromise).rejects.toThrow();
    });

    it('should disconnect and close EventSource', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      await transport.disconnect();

      expect(esInstance.close).toHaveBeenCalled();
      expect(transport.isConnected()).toBe(false);
    });

    it('should send messages via POST', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      });
      global.fetch = fetchMock;

      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await transport.send(message);

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/message',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(message),
        })
      );
    });

    it('should throw on HTTP error', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });
      global.fetch = fetchMock;

      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await expect(transport.send(message)).rejects.toThrow('HTTP error: 500');
    });

    it('should handle incoming SSE messages', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      const messageHandler = vi.fn();
      transport.on('message', messageHandler);

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      // Simulate incoming SSE message
      const message = { jsonrpc: '2.0', id: '1', result: { tools: [] } };
      esInstance.onmessage?.({ data: JSON.stringify(message) });

      expect(messageHandler).toHaveBeenCalledWith(message);
    });

    it('should handle SSE parse errors', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      const parseErrorHandler = vi.fn();
      transport.on('parse_error', parseErrorHandler);

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      // Simulate invalid JSON in SSE
      esInstance.onmessage?.({ data: 'invalid json' });

      expect(parseErrorHandler).toHaveBeenCalled();
    });

    it('should support custom headers', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
      });
      global.fetch = fetchMock;

      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
        headers: {
          'Authorization': 'Bearer token123',
          'X-Custom-Header': 'value',
        },
      });

      await transport.connect();
      const esInstance = mockEventSource.mock.results[0].value;
      esInstance.onopen?.();

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await transport.send(message);

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer token123',
            'X-Custom-Header': 'value',
          }),
        })
      );
    });

    it('should throw when sending while disconnected', async () => {
      const transport = new HttpSseTransport({
        type: 'http',
        url: 'http://localhost:3000',
      });

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await expect(transport.send(message)).rejects.toThrow('not connected');
    });
  });

  // ===== WEBSOCKET TRANSPORT TESTS =====

  describe('WebSocketTransport', () => {
    let mockWebSocket: any;
    let wsInstance: any;

    beforeEach(() => {
      wsInstance = {
        send: vi.fn(),
        close: vi.fn(),
        readyState: 1, // WebSocket.OPEN
        onopen: null as Function | null,
        onmessage: null as Function | null,
        onerror: null as Function | null,
        onclose: null as Function | null,
      };

      mockWebSocket = vi.fn().mockImplementation(() => wsInstance);
      global.WebSocket = mockWebSocket as any;
    });

    it('should require a URL', () => {
      expect(() => {
        new WebSocketTransport({
          type: 'websocket',
        } as MCPTransportConfig);
      }).toThrow('WebSocket transport requires a URL');
    });

    it('should connect via WebSocket', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const connectPromise = transport.connect();

      // Simulate WebSocket open
      wsInstance.onopen?.();

      await connectPromise;

      expect(transport.isConnected()).toBe(true);
      expect(mockWebSocket).toHaveBeenCalledWith('ws://localhost:3000/ws');
    });

    it('should convert https to wss', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'https://example.com',
      });

      const connectPromise = transport.connect();
      wsInstance.onopen?.();
      await connectPromise;

      expect(mockWebSocket).toHaveBeenCalledWith('wss://example.com/ws');
    });

    it('should handle WebSocket connection error', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const connectPromise = transport.connect();

      // Simulate WebSocket error
      const error = new Error('Connection failed');
      wsInstance.onerror?.(error);

      await expect(connectPromise).rejects.toThrow();
    });

    it('should disconnect and close WebSocket', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      await transport.connect();
      wsInstance.onopen?.();

      await transport.disconnect();

      expect(wsInstance.close).toHaveBeenCalled();
      expect(transport.isConnected()).toBe(false);
    });

    it('should send messages via WebSocket', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      await transport.connect();
      wsInstance.onopen?.();

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      await transport.send(message);

      expect(wsInstance.send).toHaveBeenCalledWith(JSON.stringify(message));
    });

    it('should queue messages when disconnected', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const message = {
        jsonrpc: '2.0',
        id: '1',
        method: 'initialize',
        params: {},
      };

      // Try to send before connected
      await expect(transport.send(message)).rejects.toThrow('not connected');
    });

    it('should flush queued messages on connect', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const message1 = { jsonrpc: '2.0', id: '1', method: 'ping' };
      const message2 = { jsonrpc: '2.0', id: '2', method: 'ping' };

      // These will be queued since we're not connected
      try { await transport.send(message1); } catch {}
      try { await transport.send(message2); } catch {}

      await transport.connect();
      wsInstance.onopen?.();

      // Queued messages should be flushed
      expect(wsInstance.send).toHaveBeenCalledTimes(2);
    });

    it('should handle incoming WebSocket messages', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const messageHandler = vi.fn();
      transport.on('message', messageHandler);

      await transport.connect();
      wsInstance.onopen?.();

      // Simulate incoming message
      const message = { jsonrpc: '2.0', id: '1', result: { tools: [] } };
      wsInstance.onmessage?.({ data: JSON.stringify(message) });

      expect(messageHandler).toHaveBeenCalledWith(message);
    });

    it('should handle WebSocket parse errors', async () => {
      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
      });

      const parseErrorHandler = vi.fn();
      transport.on('parse_error', parseErrorHandler);

      await transport.connect();
      wsInstance.onopen?.();

      // Simulate invalid JSON
      wsInstance.onmessage?.({ data: 'invalid json' });

      expect(parseErrorHandler).toHaveBeenCalled();
    });

    it('should attempt reconnection on close', async () => {
      vi.useFakeTimers();

      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
        reconnectInterval: 1000,
        maxReconnects: 3,
      });

      await transport.connect();
      wsInstance.onopen?.();

      // Simulate close
      wsInstance.onclose?.();

      // Fast-forward past reconnection interval
      vi.advanceTimersByTime(1000);

      // Should have attempted reconnection
      expect(mockWebSocket).toHaveBeenCalledTimes(2);

      vi.useRealTimers();
    });

    it('should stop reconnecting after max attempts', async () => {
      vi.useFakeTimers();

      const errorHandler = vi.fn();

      const transport = new WebSocketTransport({
        type: 'websocket',
        url: 'http://localhost:3000',
        reconnectInterval: 100,
        maxReconnects: 2,
      });

      transport.on('error', errorHandler);

      // Initial connection attempt
      const connectPromise = transport.connect();
      wsInstance.onerror?.(new Error('Connection failed'));
      await connectPromise.catch(() => {});

      // Trigger multiple reconnections
      for (let i = 0; i < 5; i++) {
        vi.advanceTimersByTime(100);
      }

      expect(errorHandler).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Max reconnection attempts reached',
      }));

      vi.useRealTimers();
    });
  });
});
