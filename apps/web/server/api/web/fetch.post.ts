import { URL } from 'node:url';
import { fetchWithRedirects, isPreapprovedHost, truncateContent } from '../../utils/web';

export interface FetchRequest {
  url: string;
  maxLength?: number;
  convertToMarkdown?: boolean;
  allowedHosts?: string[];
}

export interface FetchResponse {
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

export default defineEventHandler(async (event): Promise<FetchResponse> => {
  const body = await readBody(event);
  const {
    url,
    maxLength = 10000,
    convertToMarkdown = true,
    allowedHosts = []
  } = body as FetchRequest;

  if (!url || typeof url !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'URL is required'
    });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid URL format'
    });
  }

  // Check if host is preapproved
  const allAllowedHosts = [...PREAPPROVED_HOSTS, ...allowedHosts];
  if (!isPreapprovedHost(parsedUrl.hostname, allAllowedHosts)) {
    throw createError({
      statusCode: 403,
      statusMessage: `Host ${parsedUrl.hostname} is not in the preapproved list. Allowed hosts: ${allAllowedHosts.join(', ')}`
    });
  }

  try {
    // Fetch with redirect handling
    const { content, finalUrl, contentType } = await fetchWithRedirects(url, {
      maxRedirects: 5,
      timeout: 30000,
      maxSize: 5 * 1024 * 1024 // 5MB limit
    });

    // Parse HTML and extract content
    const parsed = parseHtmlContent(content, finalUrl);

    // Convert to markdown if requested
    let processedContent = parsed.content;
    if (convertToMarkdown) {
      processedContent = htmlToMarkdown(processedContent);
    }

    // Truncate if necessary
    const originalLength = processedContent.length;
    const truncated = originalLength > maxLength;
    const finalContent = truncateContent(processedContent, maxLength);

    return {
      url,
      title: parsed.title,
      content: finalContent,
      contentType: contentType || 'text/html',
      fetchedAt: new Date().toISOString(),
      truncated,
      originalLength,
      finalUrl,
      metadata: {
        description: parsed.description,
        author: parsed.author,
        publishedDate: parsed.publishedDate,
        siteName: parsed.siteName
      }
    };
  } catch (error) {
    console.error('Fetch error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch URL'
    });
  }
});

function parseHtmlContent(html: string, baseUrl: string) {
  // Simple HTML parsing without external dependencies
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch?.[1]?.trim() || 'Untitled';

  const descriptionMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i) ||
                           html.match(/<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  const description = descriptionMatch?.[1]?.trim();

  const authorMatch = html.match(/<meta[^>]*name=["']author["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const author = authorMatch?.[1]?.trim();

  const siteNameMatch = html.match(/<meta[^>]*property=["']og:site_name["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const siteName = siteNameMatch?.[1]?.trim();

  const publishedMatch = html.match(/<meta[^>]*property=["']article:published_time["'][^>]*content=["']([^"']*)["'][^>]*>/i) ||
                          html.match(/<meta[^>]*name=["']publishedDate["'][^>]*content=["']([^"']*)["'][^>]*>/i);
  const publishedDate = publishedMatch?.[1]?.trim();

  // Extract main content - try to find article or main content area
  let content = '';

  // Try article tag first
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch) {
    content = articleMatch[1] ?? '';
  } else {
    // Try main tag
    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch) {
      content = mainMatch[1] ?? '';
    } else {
      // Try content div
      const contentDivMatch = html.match(/<div[^>]*class=["'][^"']*(?:content|article|post)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
      if (contentDivMatch) {
        content = contentDivMatch[1] ?? '';
      } else {
        // Fallback to body
        const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        content = bodyMatch?.[1] ?? html;
      }
    }
  }

  // Remove script and style tags
  content = content.replace(/<script[\s\S]*?<\/script>/gi, '');
  content = content.replace(/<style[\s\S]*?<\/style>/gi, '');
  content = content.replace(/<nav[\s\S]*?<\/nav>/gi, '');
  content = content.replace(/<header[\s\S]*?<\/header>/gi, '');
  content = content.replace(/<footer[\s\S]*?<\/footer>/gi, '');
  content = content.replace(/<aside[\s\S]*?<\/aside>/gi, '');

  return {
    title,
    description,
    author,
    siteName,
    publishedDate,
    content
  };
}

function htmlToMarkdown(html: string): string {
  let markdown = html;

  // Block elements
  markdown = markdown.replace(/<h1[^>]*>([^<]*)<\/h1>/gi, '# $1\n\n');
  markdown = markdown.replace(/<h2[^>]*>([^<]*)<\/h2>/gi, '## $1\n\n');
  markdown = markdown.replace(/<h3[^>]*>([^<]*)<\/h3>/gi, '### $1\n\n');
  markdown = markdown.replace(/<h4[^>]*>([^<]*)<\/h4>/gi, '#### $1\n\n');
  markdown = markdown.replace(/<h5[^>]*>([^<]*)<\/h5>/gi, '##### $1\n\n');
  markdown = markdown.replace(/<h6[^>]*>([^<]*)<\/h6>/gi, '###### $1\n\n');

  // Paragraphs
  markdown = markdown.replace(/<p[^>]*>([^<]*)<\/p>/gi, '$1\n\n');

  // Line breaks
  markdown = markdown.replace(/<br\s*\/?>/gi, '\n');

  // Links
  markdown = markdown.replace(/<a[^>]*href=["']([^"']*)["'][^>]*>([^<]*)<\/a>/gi, '[$2]($1)');

  // Bold and italic
  markdown = markdown.replace(/<(strong|b)[^>]*>([^<]*)<\/(strong|b)>/gi, '**$2**');
  markdown = markdown.replace(/<(em|i)[^>]*>([^<]*)<\/(em|i)>/gi, '*$2*');

  // Code
  markdown = markdown.replace(/<code[^>]*>([^<]*)<\/code>/gi, '`$1`');
  markdown = markdown.replace(/<pre[^>]*>([^<]*)<\/pre>/gi, '```\n$1\n```\n\n');

  // Lists
  markdown = markdown.replace(/<li[^>]*>([^<]*)<\/li>/gi, '- $1\n');
  markdown = markdown.replace(/<\/ul>/gi, '\n');
  markdown = markdown.replace(/<\/ol>/gi, '\n');

  // Blockquotes
  markdown = markdown.replace(/<blockquote[^>]*>([^<]*)<\/blockquote>/gi, '> $1\n\n');

  // Tables (simplified)
  markdown = markdown.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (match, tableContent) => {
    const rows = tableContent.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) || [];
    if (rows.length === 0) return '';

    let tableMd = '';
    let isFirstRow = true;

    for (const row of rows) {
      const cells = row.match(/<(td|th)[^>]*>([\s\S]*?)<\/(td|th)>/gi) || [];
      if (cells.length === 0) continue;

      const cellContents = cells.map((cell: string) => {
        const content = cell.replace(/<(td|th)[^>]*>|<\/(td|th)>/gi, '').trim();
        return content;
      });

      tableMd += '| ' + cellContents.join(' | ') + ' |\n';

      if (isFirstRow) {
        tableMd += '|' + cellContents.map(() => ' --- ').join('|') + '|\n';
        isFirstRow = false;
      }
    }

    return tableMd + '\n';
  });

  // Remove remaining HTML tags
  markdown = markdown.replace(/<[^>]+>/g, '');

  // Decode HTML entities
  markdown = markdown.replace(/&lt;/g, '<');
  markdown = markdown.replace(/&gt;/g, '>');
  markdown = markdown.replace(/&amp;/g, '&');
  markdown = markdown.replace(/&quot;/g, '"');
  markdown = markdown.replace(/&#39;/g, "'");
  markdown = markdown.replace(/&nbsp;/g, ' ');

  // Clean up whitespace
  markdown = markdown.replace(/\n{3,}/g, '\n\n');
  markdown = markdown.trim();

  return markdown;
}
