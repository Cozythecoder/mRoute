import { isValidUrl, extractDomain } from '../../utils/web';

export interface CitationRequest {
  query?: string;
  urls?: string[];
  format?: 'markdown' | 'html' | 'plain';
}

export interface CitationEntry {
  id: number;
  url: string;
  domain: string;
  title?: string;
  accessedAt: string;
  snippet?: string;
}

export interface CitationsResponse {
  citations: CitationEntry[];
  query?: string;
  format: string;
  generatedAt: string;
  total: number;
}

/**
 * Generate citations for URLs or search query
 */
export default defineEventHandler(async (event): Promise<CitationsResponse> => {
  const query = getQuery(event);
  const body = await readBody(event).catch(() => ({}));

  const urls = body.urls || query.urls;
  const searchQuery = body.query || query.q || query.query;
  const format = (body.format || query.format || 'markdown') as 'markdown' | 'html' | 'plain';

  const citations: CitationEntry[] = [];

  // Process provided URLs
  if (urls) {
    const urlList = Array.isArray(urls) ? urls : [urls];

    for (const url of urlList) {
      if (typeof url === 'string' && isValidUrl(url)) {
        citations.push({
          id: citations.length + 1,
          url,
          domain: extractDomain(url),
          accessedAt: new Date().toISOString()
        });
      }
    }
  }

  // If we have a search query, we would typically search and get results
  // For now, we'll return an empty list with the query for reference
  if (searchQuery && citations.length === 0) {
    // In a real implementation, this would perform a search
    // and return citations for the search results
  }

  return {
    citations,
    query: searchQuery,
    format,
    generatedAt: new Date().toISOString(),
    total: citations.length
  };
});

/**
 * Generate formatted citation text
 */
export function generateCitationText(citation: CitationEntry, format: 'markdown' | 'html' | 'plain'): string {
  const accessedDate = new Date(citation.accessedAt).toLocaleDateString();

  switch (format) {
    case 'markdown':
      return `[${citation.id}] [${citation.domain}](${citation.url}) (accessed ${accessedDate})`;

    case 'html':
      return `<sup>[${citation.id}]</sup> <a href="${citation.url}" target="_blank" rel="noopener">${citation.domain}</a> <span class="citation-date">(accessed ${accessedDate})</span>`;

    case 'plain':
    default:
      return `[${citation.id}] ${citation.url} (accessed ${accessedDate})`;
  }
}

/**
 * Generate a bibliography from citations
 */
export function generateBibliography(citations: CitationEntry[], format: 'markdown' | 'html' | 'plain'): string {
  if (citations.length === 0) {
    return '';
  }

  const lines = citations.map(c => generateCitationText(c, format));

  switch (format) {
    case 'markdown':
      return '## References\n\n' + lines.join('\n');

    case 'html':
      return '<h2>References</h2>\n<ol class="bibliography">\n' +
        citations.map(c => `  <li>${generateCitationText(c, format)}</li>`).join('\n') +
        '\n</ol>';

    case 'plain':
    default:
      return 'References:\n\n' + lines.join('\n');
  }
}
