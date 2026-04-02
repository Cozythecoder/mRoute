/**
 * Test Infrastructure - Shared utilities for mRoute test suites
 */

import { expect, vi } from 'vitest';

// ============================================================================
// Mock Factories
// ============================================================================

export function createMockProvider(overrides = {}) {
  return {
    name: 'anthropic',
    available: true,
    models: ['claude-3-5-sonnet-20241022', 'claude-3-opus-20240229'],
    ...overrides,
  };
}

export function createMockModel(overrides = {}) {
  return {
    id: 'anthropic/claude-3-5-sonnet-20241022',
    object: 'model',
    created: 0,
    owned_by: 'anthropic',
    ...overrides,
  };
}

export function createMockLLMResponse(overrides = {}) {
  return {
    id: 'resp-123',
    model: 'claude-3-5-sonnet-20241022',
    provider: 'anthropic',
    content: 'Hello! How can I help you today?',
    usage: {
      promptTokens: 10,
      completionTokens: 15,
      totalTokens: 25,
    },
    cost: {
      input: 0.0001,
      output: 0.0002,
      total: 0.0003,
    },
    finishReason: 'stop',
    ...overrides,
  };
}

export function createMockSession(overrides = {}) {
  return {
    id: 'session-123',
    title: 'Test Session',
    description: 'Test session description',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [],
    metadata: {},
    parentId: null,
    forkCount: 0,
    tags: [],
    isArchived: false,
    ...overrides,
  };
}

export function createMockMessage(overrides = {}) {
  return {
    id: 'msg-123',
    role: 'user',
    content: 'Hello',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockAgent(overrides = {}) {
  return {
    id: 'agent-123',
    name: 'Test Agent',
    description: 'Test agent description',
    status: 'idle',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockTask(overrides = {}) {
  return {
    id: 'task-123',
    title: 'Test Task',
    description: 'Test task description',
    status: 'pending',
    priority: 'medium',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockSkill(overrides = {}) {
  return {
    id: 'skill-123',
    name: 'Test Skill',
    description: 'Test skill description',
    category: 'utility',
    enabled: true,
    ...overrides,
  };
}

export function createMockTool(overrides = {}) {
  return {
    id: 'tool-123',
    name: 'Test Tool',
    description: 'Test tool description',
    enabled: true,
    ...overrides,
  };
}

export function createMockPermission(overrides = {}) {
  return {
    id: 'perm-123',
    effect: 'ask',
    scope: 'network',
    match: '*',
    ...overrides,
  };
}

export function createMockMemoryItem(overrides = {}) {
  return {
    id: 'mem-123',
    key: 'test-key',
    value: 'test-value',
    type: 'short_term',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockCostRecord(overrides = {}) {
  return {
    id: 'cost-123',
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    promptTokens: 100,
    completionTokens: 50,
    cost: 0.00225,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockBridgeSession(overrides = {}) {
  return {
    id: 'bridge-123',
    name: 'Test Bridge',
    status: 'connected',
    url: 'http://localhost:3000',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockNotification(overrides = {}) {
  return {
    id: 'notif-123',
    title: 'Test Notification',
    message: 'Test notification message',
    type: 'info',
    read: false,
    dismissed: false,
    priority: 'medium',
    metadata: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockMcpServer(overrides = {}) {
  return {
    id: 'mcp-123',
    name: 'Test MCP Server',
    command: 'node',
    args: ['server.js'],
    connected: true,
    healthy: true,
    ...overrides,
  };
}

export function createMockAuthSession(overrides = {}) {
  return {
    id: 'auth-123',
    user: {
      id: 'user-123',
      email: 'test@example.com',
      name: 'Test User',
    },
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    provider: 'anthropic',
    ...overrides,
  };
}

// ============================================================================
// Request Helpers
// ============================================================================

export function createMockRequest(overrides = {}) {
  return {
    url: '/api/test',
    method: 'GET',
    headers: {},
    body: undefined,
    ...overrides,
  };
}

export function createMockResponse() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
    end: vi.fn().mockReturnThis(),
    writeHead: vi.fn().mockReturnThis(),
    write: vi.fn().mockReturnThis(),
  };
}

// ============================================================================
// API Response Helpers
// ============================================================================

export function createSuccessResponse(data: unknown, status = 200) {
  return {
    status,
    body: data,
    headers: { 'Content-Type': 'application/json' },
  };
}

export function createErrorResponse(message: string, status = 400, code?: string) {
  return {
    status,
    body: {
      error: message,
      ...(code && { code }),
    },
    headers: { 'Content-Type': 'application/json' },
  };
}

// ============================================================================
// Async Test Helpers
// ============================================================================

export async function waitFor(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function flushPromises(): Promise<void> {
  return new Promise(resolve => setImmediate(resolve));
}

// ============================================================================
// Type Matchers (lazy-evaluated to avoid "expect is not defined" error)
// ============================================================================

export const isUUID = () => expect.stringMatching(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
);

export const isISO8601 = () => expect.stringMatching(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/
);

export const isNonEmptyString = () => expect.stringMatching(/.+/);

// ============================================================================
// Mock Setup Helpers
// ============================================================================

export function setupFetchMock(mockResponse: unknown) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => mockResponse,
    text: async () => JSON.stringify(mockResponse),
    headers: new Map([['content-type', 'application/json']]),
  } as unknown as Response);
}

export function setupFetchError(status: number, message: string) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status,
    text: async () => message,
    json: async () => ({ error: message }),
    headers: new Map([['content-type', 'application/json']]),
  } as unknown as Response);
}

// ============================================================================
// Vitest Matchers Registration
// ============================================================================

export function registerCustomMatchers() {
  expect.extend({
    toBeValidUUID(received: string) {
      const pass = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(received);
      return {
        message: () => `expected ${received} to be a valid UUID`,
        pass,
      };
    },
    toBeISO8601(received: string) {
      const pass = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(received);
      return {
        message: () => `expected ${received} to be a valid ISO8601 date`,
        pass,
      };
    },
  });
}

// ============================================================================
// Test Data Builders
// ============================================================================

export class TestDataBuilder {
  private data: Record<string, unknown> = {};

  with<K extends keyof this>(key: K, value: this[K]): this {
    this.data[key as string] = value;
    return this;
  }

  build<T>(): T {
    return this.data as T;
  }
}

// ============================================================================
// Performance Testing Helpers
// ============================================================================

export async function measureAsync<T>(fn: () => Promise<T>): Promise<{ result: T; duration: number }> {
  const start = performance.now();
  const result = await fn();
  const duration = performance.now() - start;
  return { result, duration };
}

export function measureSync<T>(fn: () => T): { result: T; duration: number } {
  const start = performance.now();
  const result = fn();
  const duration = performance.now() - start;
  return { result, duration };
}
