/**
 * Web Search and Fetch CLI Commands
 * Commands for searching the web and fetching URL content
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { input, select } from '../prompt.js';
import { URL } from 'node:url';

// =============================================================================
// Web Search Command
// =============================================================================

export const webSearchCommand: Command = {
  name: 'web-search',
  description: 'Search the web using Anthropic Claude',
  aliases: ['search', 'ws'],
  category: 'utility',
  options: [
    {
      name: 'query',
      short: 'q',
      description: 'Search query',
      type: 'string'
    },
    {
      name: 'model',
      short: 'm',
      description: 'Claude model to use',
      type: 'string',
      default: 'claude-3-5-sonnet-20241022'
    },
    {
      name: 'max-results',
      description: 'Maximum number of search results',
      type: 'number',
      default: 10
    },
    {
      name: 'output-format',
      description: 'Output format: text, json, or citations',
      type: 'string',
      default: 'text',
      choices: ['text', 'json', 'citations']
    }
  ],
  examples: [
    {
      command: 'mroute web-search "latest TypeScript features"',
      description: 'Search for latest TypeScript features'
    },
    {
      command: 'mroute web-search -q "React 19" --max-results 5',
      description: 'Search with custom max results'
    },
    {
      command: 'mroute ws -q "AI news" --output-format json',
      description: 'Get JSON output with citations'
    }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const query = ctx.flags.query as string || ctx.args.join(' ');
    const model = ctx.flags.model as string || 'claude-3-5-sonnet-20241022';
    const maxResults = ctx.flags['max-results'] as number || 10;
    const outputFormat = ctx.flags['output-format'] as string || 'text';

    let searchQuery = query;

    // Interactive mode if no query provided
    if (!searchQuery && ctx.interactive) {
      searchQuery = await input({
        message: 'Enter your search query:',
        placeholder: 'What do you want to search for?'
      });
    }

    if (!searchQuery) {
      return {
        success: false,
        message: 'Search query is required. Use --query or provide as argument.',
        exitCode: 1
      };
    }

    output.writeln();
    output.writeln(output.bold('Searching the web...'));
    output.writeln(output.dim(`Query: ${searchQuery}`));
    output.writeln(output.dim(`Model: ${model}`));
    output.writeln();

    try {
      const result = await performWebSearch({
        query: searchQuery,
        model,
        maxResults
      });

      if (outputFormat === 'json') {
        output.writeln(JSON.stringify(result, null, 2));
      } else if (outputFormat === 'citations') {
        displayCitations(result.citations);
      } else {
        displaySearchResults(result);
      }

      return {
        success: true,
        data: result
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Web search failed',
        exitCode: 1
      };
    }
  }
};

// =============================================================================
// Web Fetch Command
// =============================================================================

export const webFetchCommand: Command = {
  name: 'web-fetch',
  description: 'Fetch and extract content from a URL',
  aliases: ['fetch', 'wf'],
  category: 'utility',
  options: [
    {
      name: 'url',
      short: 'u',
      description: 'URL to fetch',
      type: 'string',
      required: true
    },
    {
      name: 'max-length',
      description: 'Maximum content length to fetch',
      type: 'number',
      default: 10000
    },
    {
      name: 'no-markdown',
      description: 'Keep HTML instead of converting to markdown',
      type: 'boolean',
      default: false
    },
    {
      name: 'output-format',
      description: 'Output format: text, json, or content-only',
      type: 'string',
      default: 'text',
      choices: ['text', 'json', 'content-only']
    }
  ],
  examples: [
    {
      command: 'mroute web-fetch -u "https://github.com/anthropics/anthropic-cookbook"',
      description: 'Fetch GitHub repository readme'
    },
    {
      command: 'mroute fetch --url "https://docs.anthropic.com" --max-length 5000',
      description: 'Fetch docs with length limit'
    },
    {
      command: 'mroute wf -u "https://example.com" --output-format content-only',
      description: 'Get only the content, no metadata'
    }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const urlFlag = ctx.flags.url as string;
    const urlArg = ctx.args[0];
    const url = urlFlag || urlArg;
    const maxLength = ctx.flags['max-length'] as number || 10000;
    const noMarkdown = ctx.flags['no-markdown'] as boolean || false;
    const outputFormat = ctx.flags['output-format'] as string || 'text';

    let fetchUrl = url;

    // Interactive mode if no URL provided
    if (!fetchUrl && ctx.interactive) {
      fetchUrl = await input({
        message: 'Enter URL to fetch:',
        placeholder: 'https://example.com/article',
        validate: (value) => {
          try {
            new URL(value);
            return true;
          } catch {
            return 'Please enter a valid URL';
          }
        }
      });
    }

    if (!fetchUrl) {
      return {
        success: false,
        message: 'URL is required. Use --url or provide as argument.',
        exitCode: 1
      };
    }

    // Validate URL
    try {
      new URL(fetchUrl);
    } catch {
      return {
        success: false,
        message: `Invalid URL: ${fetchUrl}`,
        exitCode: 1
      };
    }

    output.writeln();
    output.writeln(output.bold('Fetching URL...'));
    output.writeln(output.dim(`URL: ${fetchUrl}`));
    output.writeln();

    try {
      const result = await fetchUrlContent({
        url: fetchUrl,
        maxLength,
        convertToMarkdown: !noMarkdown
      });

      if (outputFormat === 'json') {
        output.writeln(JSON.stringify(result, null, 2));
      } else if (outputFormat === 'content-only') {
        output.writeln(result.content);
      } else {
        displayFetchResults(result);
      }

      return {
        success: true,
        data: result
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to fetch URL',
        exitCode: 1
      };
    }
  }
};

// =============================================================================
// Citations Command
// =============================================================================

export const citationsCommand: Command = {
  name: 'citations',
  description: 'Generate citations for URLs',
  aliases: ['cite'],
  category: 'utility',
  options: [
    {
      name: 'urls',
      short: 'u',
      description: 'URLs to cite (comma-separated)',
      type: 'string'
    },
    {
      name: 'format',
      short: 'f',
      description: 'Citation format',
      type: 'string',
      default: 'markdown',
      choices: ['markdown', 'html', 'plain', 'apa', 'mla']
    }
  ],
  examples: [
    {
      command: 'mroute citations -u "https://example.com,https://example2.com"',
      description: 'Generate citations for URLs'
    },
    {
      command: 'mroute cite --format apa -u "https://github.com/anthropics/anthropic-cookbook"',
      description: 'Generate APA format citation'
    }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const urlsFlag = ctx.flags.urls as string;
    const format = ctx.flags.format as string || 'markdown';

    let urls: string[] = [];

    if (urlsFlag) {
      urls = urlsFlag.split(',').map(u => u.trim()).filter(Boolean);
    } else if (ctx.args.length > 0) {
      urls = ctx.args;
    }

    if (urls.length === 0 && ctx.interactive) {
      const urlInput = await input({
        message: 'Enter URLs to cite (comma-separated):',
        placeholder: 'https://example.com, https://example2.com'
      });
      urls = urlInput.split(',').map(u => u.trim()).filter(Boolean);
    }

    if (urls.length === 0) {
      return {
        success: false,
        message: 'At least one URL is required',
        exitCode: 1
      };
    }

    // Validate URLs
    const validUrls: string[] = [];
    for (const url of urls) {
      try {
        new URL(url);
        validUrls.push(url);
      } catch {
        output.printWarning(`Skipping invalid URL: ${url}`);
      }
    }

    if (validUrls.length === 0) {
      return {
        success: false,
        message: 'No valid URLs provided',
        exitCode: 1
      };
    }

    output.writeln();
    output.writeln(output.bold('Generating citations...'));
    output.writeln();

    const citations = validUrls.map((url, index) => ({
      id: index + 1,
      url,
      domain: extractDomain(url),
      accessedAt: new Date().toISOString()
    }));

    displayCitationsList(citations, format);

    return {
      success: true,
      data: citations
    };
  }
};

// =============================================================================
// Web Command (Parent)
// =============================================================================

export const webCommand: Command = {
  name: 'web',
  description: 'Web search and content fetching commands',
  category: 'utility',
  subcommands: [
    webSearchCommand,
    webFetchCommand,
    citationsCommand
  ],
  options: [
    {
      name: 'help',
      short: 'h',
      description: 'Show help',
      type: 'boolean'
    }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    // If no subcommand, show interactive menu
    if (ctx.args.length === 0 && ctx.interactive) {
      const choice = await select({
        message: 'What would you like to do?',
        options: [
          { value: 'search', label: 'Search the web', hint: 'Find information online' },
          { value: 'fetch', label: 'Fetch URL content', hint: 'Extract content from a URL' },
          { value: 'citations', label: 'Generate citations', hint: 'Create citations for URLs' }
        ]
      });

      switch (choice) {
        case 'search': {
          const result = await webSearchCommand.action?.(ctx);
          return result || { success: true };
        }
        case 'fetch': {
          const result = await webFetchCommand.action?.(ctx);
          return result || { success: true };
        }
        case 'citations': {
          const result = await citationsCommand.action?.(ctx);
          return result || { success: true };
        }
      }
    }

    return {
      success: true,
      message: 'Use a subcommand: search, fetch, or citations'
    };
  }
};

// =============================================================================
// Helper Functions
// =============================================================================

interface SearchOptions {
  query: string;
  model: string;
  maxResults: number;
}

interface SearchResult {
  content: string;
  citations: Array<{
    index: number;
    url: string;
    title?: string;
    publishedDate?: string;
  }>;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  model: string;
}

async function performWebSearch(options: SearchOptions): Promise<SearchResult> {
  // Check for API key
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is required');
  }

  // Dynamic import Anthropic SDK
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const anthropic = new Anthropic({ apiKey });

  const response = await anthropic.messages.create({
    model: options.model,
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: options.query
      }
    ],
    tools: [
      {
        type: 'web_search_20250305',
        name: 'web_search',
        max_results: options.maxResults
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any
    ]
  });

  const citations: SearchResult['citations'] = [];
  let content = '';

  for (const block of response.content) {
    if (block.type === 'text') {
      content += block.text;

      // Extract citations
      if ('citations' in block && Array.isArray(block.citations)) {
        for (const citation of block.citations) {
          const c = citation as unknown as { type: string; url?: string; title?: string; published_date?: string };
          if (c.type === 'url' && c.url) {
            citations.push({
              index: citations.length + 1,
              url: c.url,
              title: c.title || c.url,
              publishedDate: c.published_date
            });
          }
        }
      }
    }
  }

  return {
    content,
    citations,
    usage: {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens
    },
    model: response.model
  };
}

interface FetchOptions {
  url: string;
  maxLength: number;
  convertToMarkdown: boolean;
}

interface FetchResult {
  url: string;
  title: string;
  content: string;
  contentType: string;
  fetchedAt: string;
  truncated: boolean;
  originalLength: number;
  finalUrl: string;
  metadata: {
    description?: string;
    author?: string;
    publishedDate?: string;
    siteName?: string;
  };
}

const PREAPPROVED_HOSTS = [
  'github.com',
  'gitlab.com',
  'stackoverflow.com',
  'docs.python.org',
  'developer.mozilla.org',
  'wikipedia.org',
  'medium.com',
  'dev.to',
  'news.ycombinator.com',
  'techcrunch.com',
  'arxiv.org',
  'docs.npmjs.com',
  'docs.rs',
  'readthedocs.io',
  'readthedocs.org',
  'docs.anthropic.com',
  'platform.openai.com',
  'sdk.vercel.ai'
];

async function fetchUrlContent(options: FetchOptions): Promise<FetchResult> {
  const parsedUrl = new URL(options.url);

  // Check if host is preapproved
  if (!isPreapprovedHost(parsedUrl.hostname)) {
    throw new Error(
      `Host ${parsedUrl.hostname} is not in the preapproved list. ` +
      `Allowed hosts: ${PREAPPROVED_HOSTS.join(', ')}`
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(options.url, {
      method: 'GET',
      headers: {
        'User-Agent': 'mRoute Web Fetcher (https://github.com/mroute/mroute)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      redirect: 'follow',
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || 'text/html';
    const html = await response.text();

    // Parse HTML
    const parsed = parseHtmlContent(html, response.url);

    // Convert to markdown if requested
    let content = parsed.content;
    if (options.convertToMarkdown) {
      content = htmlToMarkdown(content);
    }

    // Truncate if necessary
    const originalLength = content.length;
    const truncated = originalLength > options.maxLength;
    const finalContent = truncateContent(content, options.maxLength);

    return {
      url: options.url,
      title: parsed.title,
      content: finalContent,
      contentType,
      fetchedAt: new Date().toISOString(),
      truncated,
      originalLength,
      finalUrl: response.url,
      metadata: {
        description: parsed.description,
        author: parsed.author,
        publishedDate: parsed.publishedDate,
        siteName: parsed.siteName
      }
    };
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

function isPreapprovedHost(hostname: string): boolean {
  const normalizedHost = hostname.toLowerCase().replace(/^www\./, '');

  return PREAPPROVED_HOSTS.some(allowed => {
    const normalizedAllowed = allowed.toLowerCase().replace(/^www\./, '');
    return normalizedHost === normalizedAllowed ||
           normalizedHost.endsWith('.' + normalizedAllowed);
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function parseHtmlContent(html: string, _baseUrl: string) {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch?.[1]?.trim() || 'Untitled';

  const descriptionMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) ||
                           html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  const description = descriptionMatch?.[1]?.trim();

  const authorMatch = html.match(/<meta[^>]*name=["']author["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const author = authorMatch?.[1]?.trim();

  const siteNameMatch = html.match(/<meta[^>]*property=["']og:site_name["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const siteName = siteNameMatch?.[1]?.trim();

  const publishedMatch = html.match(/<meta[^>]*property=["']article:published_time["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const publishedDate = publishedMatch?.[1]?.trim();

  // Extract main content
  let content = '';
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch?.[1]) {
    content = articleMatch[1];
  } else {
    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch?.[1]) {
      content = mainMatch[1];
    } else {
      const contentDivMatch = html.match(/<div[^>]*class=["'][^"']*(?:content|article|post)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
      if (contentDivMatch?.[1]) {
        content = contentDivMatch[1];
      } else {
        const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        content = bodyMatch?.[1] || html;
      }
    }
  }

  // Remove unwanted elements
  content = content.replace(/<script[\s\S]*?<\/script>/gi, '');
  content = content.replace(/<style[\s\S]*?<\/style>/gi, '');
  content = content.replace(/<nav[\s\S]*?<\/nav>/gi, '');
  content = content.replace(/<header[\s\S]*?<\/header>/gi, '');
  content = content.replace(/<footer[\s\S]*?<\/footer>/gi, '');
  content = content.replace(/<aside[\s\S]*?<\/aside>/gi, '');

  return { title, description, author, siteName, publishedDate, content };
}

function htmlToMarkdown(html: string): string {
  let md = html;

  // Headers
  md = md.replace(/<h1[^>]*>([^<]*)<\/h1>/gi, '# $1\n\n');
  md = md.replace(/<h2[^>]*>([^<]*)<\/h2>/gi, '## $1\n\n');
  md = md.replace(/<h3[^>]*>([^<]*)<\/h3>/gi, '### $1\n\n');

  // Paragraphs and breaks
  md = md.replace(/<p[^>]*>([^<]*)<\/p>/gi, '$1\n\n');
  md = md.replace(/<br\s*\/?>/gi, '\n');

  // Links
  md = md.replace(/<a[^>]*href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/gi, '[$2]($1)');

  // Formatting
  md = md.replace(/<(strong|b)[^>]*>([^<]*)<\/(strong|b)>/gi, '**$2**');
  md = md.replace(/<(em|i)[^>]*>([^<]*)<\/(em|i)>/gi, '*$2*');

  // Code
  md = md.replace(/<code[^>]*>([^<]*)<\/code>/gi, '`$1`');
  md = md.replace(/<pre[^>]*>([^<]*)<\/pre>/gi, '```\n$1\n```\n\n');

  // Lists
  md = md.replace(/<li[^>]*>([^<]*)<\/li>/gi, '- $1\n');
  md = md.replace(/<\/(ul|ol)>/gi, '\n');

  // Blockquotes
  md = md.replace(/<blockquote[^>]*>([^<]*)<\/blockquote>/gi, '> $1\n\n');

  // Remove remaining HTML tags
  md = md.replace(/<[^>]+>/g, '');

  // Decode entities
  md = md.replace(/&lt;/g, '<');
  md = md.replace(/&gt;/g, '>');
  md = md.replace(/&amp;/g, '&');
  md = md.replace(/&quot;/g, '"');
  md = md.replace(/&#39;/g, "'");

  // Clean up whitespace
  md = md.replace(/\n{3,}/g, '\n\n');

  return md.trim();
}

function truncateContent(content: string, maxLength: number): string {
  if (content.length <= maxLength) return content;

  const truncated = content.substring(0, maxLength);
  const lastSentence = truncated.match(/.*[.!?][\s]/);

  if (lastSentence && lastSentence[0].length > maxLength * 0.8) {
    return lastSentence[0].trim() + '\n\n[Content truncated...]';
  }

  const lastWord = truncated.match(/.*\s/);
  if (lastWord) {
    return lastWord[0].trim() + '\n\n[Content truncated...]';
  }

  return truncated + '\n\n[Content truncated...]';
}

function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Display functions
function displaySearchResults(result: SearchResult) {
  output.writeln(output.bold('Search Results'));
  output.writeln('='.repeat(50));
  output.writeln();
  output.writeln(result.content);
  output.writeln();

  if (result.citations.length > 0) {
    output.writeln(output.bold('Sources:'));
    for (const citation of result.citations) {
      output.writeln(`  [${citation.index}] ${citation.title || citation.url}`);
      output.writeln(`      ${output.dim(citation.url)}`);
      if (citation.publishedDate) {
        output.writeln(`      Published: ${citation.publishedDate}`);
      }
    }
    output.writeln();
  }

  output.writeln(output.dim(`Tokens: ${result.usage.inputTokens} in / ${result.usage.outputTokens} out | Model: ${result.model}`));
}

function displayCitations(citations: SearchResult['citations']) {
  output.writeln(output.bold('Citations'));
  output.writeln('='.repeat(50));
  output.writeln();

  for (const citation of citations) {
    output.writeln(`[${citation.index}] ${citation.title || citation.url}`);
    output.writeln(`    URL: ${citation.url}`);
    if (citation.publishedDate) {
      output.writeln(`    Published: ${citation.publishedDate}`);
    }
    output.writeln();
  }
}

function displayFetchResults(result: FetchResult) {
  output.writeln(output.bold(result.title));
  output.writeln(output.dim(result.finalUrl));
  output.writeln('='.repeat(50));
  output.writeln();

  if (result.metadata.description) {
    output.writeln(result.metadata.description);
    output.writeln();
  }

  output.writeln(result.content);
  output.writeln();

  if (result.truncated) {
    output.writeln(output.dim(`[Content truncated from ${result.originalLength.toLocaleString()} characters]`));
  }

  output.writeln();
  output.writeln(output.dim(`Fetched: ${new Date(result.fetchedAt).toLocaleString()}`));
}

interface CitationEntry {
  id: number;
  url: string;
  domain: string;
  accessedAt: string;
}

function displayCitationsList(citations: CitationEntry[], format: string) {
  output.writeln(output.bold('References'));
  output.writeln('='.repeat(50));
  output.writeln();

  for (const citation of citations) {
    const accessedDate = new Date(citation.accessedAt).toLocaleDateString();

    switch (format) {
      case 'markdown':
        output.writeln(`[${citation.id}] [${citation.domain}](${citation.url}) (accessed ${accessedDate})`);
        break;
      case 'html':
        output.writeln(`<sup>[${citation.id}]</sup> <a href="${citation.url}">${citation.domain}</a> (accessed ${accessedDate})`);
        break;
      case 'apa':
        output.writeln(`[${citation.id}] ${citation.domain}. Retrieved ${accessedDate}, from ${citation.url}`);
        break;
      case 'mla':
        output.writeln(`[${citation.id}] "${citation.domain}." Web. ${accessedDate}. <${citation.url}>.`);
        break;
      case 'plain':
      default:
        output.writeln(`[${citation.id}] ${citation.url} (accessed ${accessedDate})`);
    }
  }
}
