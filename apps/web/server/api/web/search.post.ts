import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

export interface SearchResult {
  type: 'text' | 'citation';
  text?: string;
  citations?: Array<{
    type: 'url';
    url: string;
    title?: string;
    published_date?: string;
  }>;
}

export interface WebSearchResponse {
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

export default defineEventHandler(async (event): Promise<WebSearchResponse> => {
  const body = await readBody(event);
  const { query, model = 'claude-3-5-sonnet-20241022', maxResults = 10 } = body;

  if (!query || typeof query !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Query is required'
    });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    throw createError({
      statusCode: 500,
      statusMessage: 'ANTHROPIC_API_KEY not configured'
    });
  }

  try {
    const response = await anthropic.messages.create({
      model,
      max_tokens: 4096,
      messages: [
        {
          role: 'user',
          content: query
        }
      ],
      tools: [
        {
          type: 'web_search',
          name: 'web_search',
          max_results: maxResults
        } as any
      ]
    });

    const citations: WebSearchResponse['citations'] = [];
    let content = '';

    for (const block of response.content) {
      if (block.type === 'text') {
        content += block.text;

        // Extract citations from text block if present
        if ('citations' in block && Array.isArray(block.citations)) {
          for (const citation of block.citations) {
            if ('url' in citation && citation.url) {
              citations.push({
                index: citations.length + 1,
                url: citation.url as string,
                title: (citation as any).title as string || (citation.url as string),
                publishedDate: (citation as any).published_date as string | undefined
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
  } catch (error) {
    console.error('Web search error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Web search failed'
    });
  }
});
