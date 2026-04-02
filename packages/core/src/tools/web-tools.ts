/**
 * mRoute Core - Web Tools
 * Web search and content fetching tools
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';

// ============================================
// Web Search Tool
// ============================================

const WebSearchInputSchema = z.object({
  query: z.string().describe('Search query to execute'),
  numResults: z.number().optional().default(10).describe('Number of search results to return (max 20)'),
  recencyDays: z.number().optional().describe('Filter results to this many days back'),
});

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  date?: string;
}

export class WebSearchTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'WebSearchTool',
    description: 'Search the web for information. Returns search results with titles, URLs, and snippets.',
    category: 'web',
    inputSchema: WebSearchInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Search for TypeScript tips',
        input: { query: 'TypeScript best practices 2024', numResults: 5 },
        description: 'Search for TypeScript best practices',
      },
      {
        name: 'Recent news search',
        input: { query: 'AI developments', numResults: 10, recencyDays: 7 },
        description: 'Search for recent AI news',
      },
    ],
    aliases: ['web_search', 'search'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { query, numResults, recencyDays } = input as z.infer<typeof WebSearchInputSchema>;

    this.reportProgress(context, 'searching', `Searching web for "${query}"...`, 0);

    // Check permission
    if (!context.permissions.webSearch) {
      throw new Error('Permission denied: web search not allowed');
    }

    const maxResults = Math.min(numResults, 20);

    // Use DuckDuckGo for web search (no API key required)
    try {
      this.reportProgress(context, 'fetching', `Fetching search results...`, 30);

      // Build search URL
      const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;

      const response = await fetch(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      if (!response.ok) {
        throw new Error(`Search failed: ${response.status} ${response.statusText}`);
      }

      this.reportProgress(context, 'parsing', `Parsing search results...`, 60);

      const html = await response.text();

      // Parse results (simple regex-based parsing)
      const results: WebSearchResult[] = [];

      // Extract result blocks
      const resultRegex = /<div class="result__body">[\s\S]*?<\/div>\s*<\/div>/g;
      const matches = html.match(resultRegex) || [];

      for (const resultBlock of matches.slice(0, maxResults)) {
        const titleMatch = resultBlock.match(/<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/);
        const urlMatch = resultBlock.match(/<a[^>]*class="result__a"[^>]*href="([^"]*)/);
        const snippetMatch = resultBlock.match(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);

        if (titleMatch && urlMatch) {
          results.push({
            title: this.stripHtml(titleMatch[1] || ''),
            url: this.decodeUrl(urlMatch[1] || ''),
            snippet: this.stripHtml(snippetMatch?.[1] || ''),
          });
        }
      }

      this.reportProgress(context, 'complete', `Found ${results.length} results`, 100, {
        type: 'web_content',
        count: results.length,
      });

      return {
        type: 'web_search',
        query,
        results,
        total: results.length,
      };
    } catch (error) {
      throw new Error(`Web search failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#x27;/g, "'")
      .trim();
  }

  private decodeUrl(url: string): string {
    try {
      // DuckDuckGo URLs are often encoded
      if (url.startsWith('//')) {
        return 'https:' + url;
      }
      if (url.startsWith('/l/?')) {
        const uddgMatch = url.match(/uddg=([^&]*)/);
        if (uddgMatch) {
          return decodeURIComponent(uddgMatch[1] || '');
        }
      }
      return url;
    } catch {
      return url;
    }
  }
}

// ============================================
// Web Fetch Tool
// ============================================

const WebFetchInputSchema = z.object({
  url: z.string().describe('URL to fetch content from'),
  maxLength: z.number().optional().default(10000).describe('Maximum number of characters to return'),
  raw: z.boolean().optional().default(false).describe('Return raw HTML instead of extracted text'),
  headers: z.record(z.string()).optional().describe('Additional HTTP headers to send'),
});

export interface WebFetchResult {
  url: string;
  title?: string;
  content: string;
  contentType?: string;
  statusCode: number;
}

export class WebFetchTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'WebFetchTool',
    description: 'Fetch content from a URL. Returns the extracted text content or raw HTML.',
    category: 'web',
    inputSchema: WebFetchInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Fetch article content',
        input: { url: 'https://example.com/article', maxLength: 5000 },
        description: 'Fetch and extract article text',
      },
      {
        name: 'Fetch raw HTML',
        input: { url: 'https://example.com', raw: true },
        description: 'Fetch raw HTML content',
      },
    ],
    aliases: ['fetch', 'curl', 'get'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { url, maxLength, raw, headers } = input as z.infer<typeof WebFetchInputSchema>;

    this.reportProgress(context, 'fetching', `Fetching content from ${url}...`, 0);

    // Check permission
    if (!context.permissions.webAccess) {
      throw new Error('Permission denied: web access not allowed');
    }

    try {
      // Validate URL
      const parsedUrl = new URL(url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Only HTTP and HTTPS URLs are supported');
      }

      this.reportProgress(context, 'connecting', `Connecting to server...`, 20);

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          ...headers,
        },
        redirect: 'follow',
      });

      this.reportProgress(context, 'downloading', `Downloading content...`, 50);

      const contentType = response.headers.get('content-type') || 'text/html';
      let content: string;

      if (contentType.includes('application/json')) {
        const json = await response.json();
        content = JSON.stringify(json, null, 2);
      } else {
        content = await response.text();
      }

      this.reportProgress(context, 'processing', `Processing content...`, 80);

      // Extract text from HTML if not raw mode
      let extractedContent = content;
      let title: string | undefined;

      if (!raw && contentType.includes('text/html')) {
        // Extract title
        const titleMatch = content.match(/<title[^>]*>([^<]*)<\/title>/i);
        title = titleMatch?.[1]?.trim();

        // Extract text content (simple approach)
        extractedContent = this.extractText(content);
      }

      // Truncate if needed
      const finalContent = extractedContent.length > maxLength
        ? extractedContent.substring(0, maxLength) + '\n\n[Content truncated...]'
        : extractedContent;

      this.reportProgress(context, 'complete', `Successfully fetched content`, 100, {
        type: 'web_content',
        size: finalContent.length,
      });

      return {
        type: 'web_content',
        url,
        title,
        content: finalContent,
        contentType,
        statusCode: response.status,
        originalLength: extractedContent.length,
        truncated: extractedContent.length > maxLength,
      };
    } catch (error) {
      throw new Error(`Failed to fetch URL: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private extractText(html: string): string {
    // Remove script and style tags with content
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

    // Remove other unwanted tags
    text = text
      .replace(/<nav[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[\s\S]*?<\/header>/gi, '')
      .replace(/<aside[\s\S]*?<\/aside>/gi, '');

    // Convert common block elements to newlines
    text = text
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/div>/gi, '\n')
      .replace(/<\/h[1-6]>/gi, '\n\n');

    // Remove remaining tags
    text = text.replace(/<[^>]*>/g, '');

    // Decode HTML entities
    text = text
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

    // Clean up whitespace
    text = text
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n');

    return text.trim();
  }
}
