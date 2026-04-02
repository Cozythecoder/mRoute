/**
 * Web utilities for URL fetching and content processing
 */

import { URL } from 'node:url';

export interface FetchOptions {
  maxRedirects?: number;
  timeout?: number;
  maxSize?: number;
  headers?: Record<string, string>;
}

export interface FetchResult {
  content: string;
  finalUrl: string;
  contentType?: string;
  statusCode: number;
}

/**
 * Check if a hostname is in the preapproved list
 */
export function isPreapprovedHost(hostname: string, allowedHosts: string[]): boolean {
  const normalizedHost = hostname.toLowerCase().replace(/^www\./, '');

  return allowedHosts.some(allowed => {
    const normalizedAllowed = allowed.toLowerCase().replace(/^www\./, '');

    // Exact match
    if (normalizedHost === normalizedAllowed) {
      return true;
    }

    // Subdomain match (e.g., docs.example.com matches example.com)
    if (normalizedHost.endsWith('.' + normalizedAllowed)) {
      return true;
    }

    return false;
  });
}

/**
 * Fetch URL with redirect handling
 */
export async function fetchWithRedirects(
  url: string,
  options: FetchOptions = {}
): Promise<FetchResult> {
  const {
    maxRedirects = 5,
    timeout = 30000,
    maxSize = 5 * 1024 * 1024,
    headers = {}
  } = options;

  let currentUrl = url;
  let redirectCount = 0;

  const defaultHeaders = {
    'User-Agent': 'mRoute Web Fetcher (https://github.com/mroute/mroute)',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    ...headers
  };

  while (redirectCount < maxRedirects) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        headers: defaultHeaders,
        redirect: 'manual',
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      // Handle redirects
      if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
        const location = response.headers.get('location')!;
        currentUrl = new URL(location, currentUrl).toString();
        redirectCount++;
        continue;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Check content size
      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength) > maxSize) {
        throw new Error(`Content too large: ${contentLength} bytes (max: ${maxSize})`);
      }

      // Read response with size limit
      const contentType = response.headers.get('content-type') || 'text/html';
      const buffer = await response.arrayBuffer();

      if (buffer.byteLength > maxSize) {
        throw new Error(`Content too large: ${buffer.byteLength} bytes (max: ${maxSize})`);
      }

      // Decode based on content type
      let content: string;
      if (contentType.includes('charset=utf-8')) {
        content = new TextDecoder('utf-8').decode(buffer);
      } else if (contentType.includes('charset=')) {
        const charset = contentType.match(/charset=([^;]+)/i)?.[1] || 'utf-8';
        content = new TextDecoder(charset).decode(buffer);
      } else {
        // Try UTF-8 first, fallback to latin1
        try {
          content = new TextDecoder('utf-8').decode(buffer);
        } catch {
          content = new TextDecoder('iso-8859-1').decode(buffer);
        }
      }

      return {
        content,
        finalUrl: currentUrl,
        contentType,
        statusCode: response.status
      };
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  throw new Error(`Too many redirects (${maxRedirects})`);
}

/**
 * Truncate content to maximum length with ellipsis
 */
export function truncateContent(content: string, maxLength: number): string {
  if (content.length <= maxLength) {
    return content;
  }

  // Try to truncate at a sentence boundary
  const truncated = content.substring(0, maxLength);
  const lastSentence = truncated.match(/.*[.!?][\s]/);

  if (lastSentence && lastSentence[0].length > maxLength * 0.8) {
    return lastSentence[0].trim() + '\n\n[Content truncated...]';
  }

  // Try to truncate at a word boundary
  const lastWord = truncated.match(/.*\s/);
  if (lastWord) {
    return lastWord[0].trim() + '\n\n[Content truncated...]';
  }

  return truncated + '\n\n[Content truncated...]';
}

/**
 * Extract domain from URL
 */
export function extractDomain(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Normalize URL
 */
export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Remove trailing slash
    parsed.pathname = parsed.pathname.replace(/\/$/, '');
    // Remove fragment
    parsed.hash = '';
    // Remove common tracking parameters
    const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
    for (const param of trackingParams) {
      parsed.searchParams.delete(param);
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
