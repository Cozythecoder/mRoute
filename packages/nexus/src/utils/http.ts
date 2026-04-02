/**
 * HTTP Utilities - Fetch with retry and authentication
 */

export interface RequestInitWithRetry extends RequestInit {
  timeout?: number;
}

/**
 * Perform fetch with automatic retry
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInitWithRetry = {},
  retries = 3,
  backoff = 300
): Promise<Response> {
  const timeout = options.timeout || 30000;

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Retry on 5xx errors
      if (response.status >= 500 && attempt < retries - 1) {
        await sleep(backoff * Math.pow(2, attempt));
        continue;
      }

      return response;
    } catch (error) {
      if (attempt === retries - 1) {
        throw error;
      }
      await sleep(backoff * Math.pow(2, attempt));
    }
  }

  throw new Error(`Failed to fetch ${url} after ${retries} attempts`);
}

/**
 * Create authentication headers
 */
export function createAuthHeaders(apiKey: string | undefined): Record<string, string> {
  if (!apiKey) {
    throw new Error("API key is required");
  }
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parse SSE (Server-Sent Events) stream
 */
export async function* parseSSEStream(
  response: Response
): AsyncGenerator<{ event: string | undefined; data: unknown }> {
  if (!response.body) {
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      let currentEvent: string | undefined;
      let currentData = "";

      for (const line of lines) {
        if (line.startsWith("event:")) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          currentData = line.slice(5).trim();
        } else if (line === "" && currentData) {
          try {
            yield { event: currentEvent, data: JSON.parse(currentData) };
          } catch {
            yield { event: currentEvent, data: currentData };
          }
          currentEvent = undefined;
          currentData = "";
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Build URL with query parameters
 */
export function buildUrl(
  baseUrl: string | undefined,
  path: string,
  params?: Record<string, string | number | boolean | undefined>
): string {
  if (!baseUrl) {
    throw new Error("Base URL is required");
  }
  const url = new URL(path, baseUrl);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}
