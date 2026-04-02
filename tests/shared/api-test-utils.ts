/**
 * API Test Utilities - Shared utilities for API endpoint tests
 */

import { vi, expect } from 'vitest';
import type { ServerResponse, IncomingMessage } from 'node:http';
import { EventEmitter } from 'node:events';

// ============================================================================
// Mock HTTP Helpers
// ============================================================================

export function createMockIncomingMessage(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  const req = new EventEmitter() as IncomingMessage;

  Object.assign(req, {
    url: '/api/test',
    method: 'GET',
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  });

  return req;
}

export function createMockServerResponse(): ServerResponse {
  const res = new EventEmitter() as ServerResponse;

  Object.assign(res, {
    statusCode: 200,
    headers: {},
    writeHead: vi.fn(function(status: number, headers?: Record<string, string>) {
      this.statusCode = status;
      if (headers) Object.assign(this.headers, headers);
      return this;
    }),
    write: vi.fn().mockReturnThis(),
    end: vi.fn().mockReturnThis(),
    setHeader: vi.fn(function(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
      return this;
    }),
    getHeader: vi.fn(function(name: string) {
      return this.headers[name.toLowerCase()];
    }),
  });

  return res;
}

// ============================================================================
// Auth Helpers
// ============================================================================

export function createAuthHeader(token: string = 'test-token'): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

export function createApiKeyHeader(apiKey: string = 'test-api-key'): { 'x-api-key': string } {
  return { 'x-api-key': apiKey };
}

// ============================================================================
// Response Validation
// ============================================================================

export function expectSuccessResponse(response: { status: number }, expectedStatus = 200) {
  expect(response.status).toBe(expectedStatus);
}

export function expectErrorResponse(response: { status: number; body?: { error?: string } }, expectedStatus: number, expectedMessage?: string) {
  expect(response.status).toBe(expectedStatus);
  if (expectedMessage && response.body?.error) {
    expect(response.body.error).toContain(expectedMessage);
  }
}

export function expectJsonResponse(response: { headers?: Record<string, string> }) {
  expect(response.headers?.['content-type']).toContain('application/json');
}

// ============================================================================
// Request Body Builders
// ============================================================================

export function createChatRequest(overrides = {}) {
  return {
    messages: [{ role: 'user', content: 'Hello' }],
    model: 'claude-3-5-sonnet-20241022',
    provider: 'anthropic',
    temperature: 0.7,
    max_tokens: 1024,
    ...overrides,
  };
}

export function createSessionRequest(overrides = {}) {
  return {
    title: 'Test Session',
    description: 'Test session description',
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    ...overrides,
  };
}

export function createAgentRequest(overrides = {}) {
  return {
    name: 'Test Agent',
    description: 'Test agent description',
    instructions: 'You are a helpful assistant.',
    ...overrides,
  };
}

export function createTaskRequest(overrides = {}) {
  return {
    title: 'Test Task',
    description: 'Test task description',
    priority: 'medium',
    ...overrides,
  };
}

export function createSkillRequest(overrides = {}) {
  return {
    name: 'test-skill',
    description: 'Test skill description',
    category: 'utility',
    ...overrides,
  };
}

export function createToolRequest(overrides = {}) {
  return {
    name: 'test-tool',
    description: 'Test tool description',
    enabled: true,
    ...overrides,
  };
}

// ============================================================================
// Stream Testing
// ============================================================================

export async function* mockStreamGenerator<T>(items: T[]): AsyncGenerator<T> {
  for (const item of items) {
    yield item;
  }
}

export async function collectStream<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of stream) {
    items.push(item);
  }
  return items;
}
