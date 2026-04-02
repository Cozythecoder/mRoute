/**
 * Web Tools Tests
 * Tests for WebSearchTool and WebFetchTool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  WebSearchTool,
  WebFetchTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';

describe('Web Tools', () => {
  let executor: ReturnType<typeof createToolExecutor>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    executor = createToolExecutor({
      workspaceRoot: '/tmp',
      permissions: {
        ...DEFAULT_PERMISSIONS,
        webSearch: true,
        webAccess: true,
      },
    });

    toolRegistry.register(new WebSearchTool());
    toolRegistry.register(new WebFetchTool());

    // Mock fetch globally
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    toolRegistry.unregister('websearchtool');
    toolRegistry.unregister('webfetchtool');
    vi.restoreAllMocks();
  });

  describe('WebSearchTool', () => {
    it('should search the web successfully', async () => {
      const mockHtml = `
        <div class="result__body">
          <a class="result__a" href="https://example.com">Example Title</a>
          <a class="result__snippet">Example snippet content</a>
        </div>
        <div class="result__body">
          <a class="result__a" href="https://test.com">Test Title</a>
          <a class="result__snippet">Test snippet content</a>
        </div>
      `;

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test query',
        numResults: 5,
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('web_search');
      expect(result.result?.query).toBe('test query');
      expect(result.result?.results).toHaveLength(2);
      expect(result.result?.results[0]).toHaveProperty('title');
      expect(result.result?.results[0]).toHaveProperty('url');
      expect(result.result?.results[0]).toHaveProperty('snippet');
    });

    it('should limit search results', async () => {
      const mockHtml = Array(20)
        .fill(null)
        .map(
          (_, i) => `
        <div class="result__body">
          <a class="result__a" href="https://example${i}.com">Title ${i}</a>
          <a class="result__snippet">Snippet ${i}</a>
        </div>
      `
        )
        .join('');

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
        numResults: 5,
      });

      expect(result.success).toBe(true);
      expect(result.result?.results.length).toBeLessThanOrEqual(5);
    });

    it('should cap results at maximum (20)', async () => {
      const mockHtml = Array(30)
        .fill(null)
        .map(
          (_, i) => `
        <div class="result__body">
          <a class="result__a" href="https://example${i}.com">Title ${i}</a>
        </div>
      `
        )
        .join('');

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
        numResults: 50, // Request more than max
      });

      expect(result.success).toBe(true);
      expect(result.result?.total).toBeLessThanOrEqual(20);
    });

    it('should handle search API errors', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        text: async () => 'Rate limited',
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('429');
    });

    it('should handle network errors', async () => {
      fetchMock.mockRejectedValueOnce(new Error('Network error'));

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Network error');
    });

    it('should fail without web search permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          webSearch: false,
        },
      });

      const result = await restrictedExecutor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during search', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '<div class="result__body"><a class="result__a" href="/test">Test</a></div>',
      });

      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, webSearch: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('WebSearchTool', { query: 'test' });

      expect(progressStages).toContain('searching');
      expect(progressStages).toContain('fetching');
      expect(progressStages).toContain('parsing');
      expect(progressStages).toContain('complete');
    });

    it('should work with alias', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '<div class="result__body"><a class="result__a" href="/test">Test</a></div>',
      });

      const result = await executor.execute('web_search', { query: 'test' });

      expect(result.success).toBe(true);
    });

    it('should validate input schema', async () => {
      const result = await executor.execute('WebSearchTool', {
        invalidField: 'value',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should handle empty search results', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '<html><body>No results</body></html>',
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'xyznonexistent12345',
      });

      expect(result.success).toBe(true);
      expect(result.result?.results).toHaveLength(0);
    });

    it('should decode DuckDuckGo URLs properly', async () => {
      const mockHtml = `
        <div class="result__body">
          <a class="result__a" href="/l/?kh=-1&amp;uddg=https%3A%2F%2Fexample.com">Title</a>
          <a class="result__snippet">Snippet</a>
        </div>
      `;

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.success).toBe(true);
      expect(result.result?.results[0]?.url).toBe('https://example.com');
    });

    it('should strip HTML from results', async () => {
      const mockHtml = `
        <div class="result__body">
          <a class="result__a" href="https://example.com">&lt;b&gt;Title&lt;/b&gt;</a>
          <a class="result__snippet">&amp;quot;Quoted&amp;quot; &amp;amp; special</a>
        </div>
      `;

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.success).toBe(true);
      expect(result.result?.results[0]?.title).not.toContain('<b>');
      expect(result.result?.results[0]?.snippet).toContain('"Quoted"');
      expect(result.result?.results[0]?.snippet).toContain('&');
    });
  });

  describe('WebFetchTool', () => {
    it('should fetch HTML content', async () => {
      const mockHtml = `
        <html>
          <head><title>Test Page</title></head>
          <body>
            <h1>Heading</h1>
            <p>This is a paragraph.</p>
          </body>
        </html>
      `;

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('web_content');
      expect(result.result?.title).toBe('Test Page');
      expect(result.result?.content).toContain('Heading');
      expect(result.result?.content).toContain('paragraph');
      expect(result.result?.statusCode).toBe(200);
    });

    it('should fetch JSON content', async () => {
      const mockJson = { key: 'value', nested: { data: true } };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => mockJson,
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://api.example.com/data',
      });

      expect(result.success).toBe(true);
      expect(result.result?.content).toContain('key');
      expect(result.result?.content).toContain('value');
    });

    it('should return raw HTML when requested', async () => {
      const mockHtml = '<html><body>Raw content</body></html>';

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com',
        raw: true,
      });

      expect(result.success).toBe(true);
      expect(result.result?.content).toBe(mockHtml);
    });

    it('should respect maxLength parameter', async () => {
      const mockHtml = '<html><body>' + 'a'.repeat(5000) + '</body></html>';

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com',
        maxLength: 100,
      });

      expect(result.success).toBe(true);
      expect(result.result?.truncated).toBe(true);
      expect(result.result?.content.length).toBeLessThanOrEqual(100 + '[Content truncated...]'.length + 2);
    });

    it('should send custom headers', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/plain']]),
        text: async () => 'OK',
      });

      await executor.execute('WebFetchTool', {
        url: 'https://api.example.com',
        headers: {
          Authorization: 'Bearer token123',
          'X-Custom-Header': 'value',
        },
      });

      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.example.com',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer token123',
            'X-Custom-Header': 'value',
          }),
        })
      );
    });

    it('should only allow HTTP and HTTPS protocols', async () => {
      const result = await executor.execute('WebFetchTool', {
        url: 'file:///etc/passwd',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Only HTTP and HTTPS');
    });

    it('should handle HTTP errors', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        text: async () => 'Not found',
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com/nonexistent',
      });

      expect(result.success).toBe(true); // Tool succeeds even with 404
      expect(result.result?.statusCode).toBe(404);
    });

    it('should handle network errors', async () => {
      fetchMock.mockRejectedValueOnce(new Error('Connection refused'));

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Connection refused');
    });

    it('should fail without web access permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: {
          ...DEFAULT_PERMISSIONS,
          webAccess: false,
        },
      });

      const result = await restrictedExecutor.execute('WebFetchTool', {
        url: 'https://example.com',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during fetch', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/plain']]),
        text: async () => 'Content',
      });

      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: '/tmp',
        permissions: { ...DEFAULT_PERMISSIONS, webAccess: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('WebFetchTool', { url: 'https://example.com' });

      expect(progressStages).toContain('fetching');
      expect(progressStages).toContain('connecting');
      expect(progressStages).toContain('downloading');
      expect(progressStages).toContain('complete');
    });

    it('should work with aliases', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/plain']]),
        text: async () => 'OK',
      });

      const result1 = await executor.execute('fetch', { url: 'https://example.com' });
      expect(result1.success).toBe(true);
    });

    it('should validate URL format', async () => {
      const result = await executor.execute('WebFetchTool', {
        url: 'not-a-valid-url',
      });

      expect(result.success).toBe(false);
    });

    it('should remove script and style tags from content', async () => {
      const mockHtml = `
        <html>
          <head>
            <style>body { color: red; }</style>
            <script>alert('xss');</script>
          </head>
          <body>
            <nav>Navigation</nav>
            <main>Main content</main>
            <footer>Footer</footer>
          </body>
        </html>
      `;

      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'text/html']]),
        text: async () => mockHtml,
      });

      const result = await executor.execute('WebFetchTool', {
        url: 'https://example.com',
      });

      expect(result.success).toBe(true);
      expect(result.result?.content).not.toContain('body { color: red; }');
      expect(result.result?.content).not.toContain("alert('xss')");
      expect(result.result?.content).not.toContain('Navigation');
      expect(result.result?.content).not.toContain('Footer');
    });
  });

  describe('Error Handling', () => {
    it('should provide recoverable flag in errors', async () => {
      fetchMock.mockRejectedValueOnce(new Error('Network error'));

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.error?.recoverable).toBe(true);
    });

    it('should include execution time', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '<div class="result__body"><a class="result__a" href="/test">Test</a></div>',
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should include requestId', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '<div class="result__body"><a class="result__a" href="/test">Test</a></div>',
      });

      const result = await executor.execute('WebSearchTool', {
        query: 'test',
      });

      expect(result.requestId).toMatch(/^req-/);
    });
  });
});
