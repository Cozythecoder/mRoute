import { once } from "node:events";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import type { Server } from "node:http";

// Mock the mroute module before importing the server
vi.mock("mroute", async () => {
  return {
    MRoute: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      listProviders: vi.fn().mockResolvedValue([
        { name: "anthropic", available: true },
        { name: "openai", available: true },
      ]),
      listModels: vi.fn().mockResolvedValue([
        "anthropic/claude-3-5-sonnet-20241022",
        "openai/gpt-4o",
      ]),
      chat: vi.fn().mockResolvedValue({
        id: "chat_123",
        model: "claude-3-5-sonnet-20241022",
        provider: "anthropic",
        content: "hello from api",
        usage: {
          promptTokens: 10,
          completionTokens: 5,
          totalTokens: 15,
        },
      }),
      streamChat: vi.fn().mockImplementation(async function* () {
        yield { type: "start", id: "stream_123" };
        yield { type: "content", delta: { content: "hello" } };
        yield { type: "finish", finishReason: "stop" };
      }),
    })),
  };
});

// Import after mocking
const { startApiServer } = await import("../src/index.js");

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error: Error | undefined) => {
            if (error) {
              reject(error);
              return;
            }
            resolve();
          });
        })
    )
  );
});

async function startTestServer(): Promise<{ baseUrl: string; server: Server }> {
  const server = await startApiServer({ host: "127.0.0.1", port: 0 });
  servers.push(server);

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Expected the test server to bind to a TCP port.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    server,
  };
}

describe("@mroute/api", () => {
  it("returns health status", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.status).toBe("ok");
    expect(typeof body.providerCount).toBe("number");
  });

  it("returns providers list", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/providers`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.object).toBe("list");
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("returns models list (OpenAI compatible)", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/models`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.object).toBe("list");
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("handles chat completions (OpenAI compatible)", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3-5-sonnet-20241022",
        messages: [{ role: "user", content: "hello" }],
      }),
    });

    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.object).toBe("chat.completion");
    expect(body.choices[0].message.content).toBe("hello from api");
  });

  it("handles direct mRoute chat endpoint", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "anthropic",
        model: "claude-3-5-sonnet-20241022",
        messages: [{ role: "user", content: "hello" }],
      }),
    });

    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.id).toBe("chat_123");
    expect(body.provider).toBe("anthropic");
    expect(body.content).toBe("hello from api");
  });

  it("handles streaming chat completions", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3-5-sonnet-20241022",
        messages: [{ role: "user", content: "hello" }],
        stream: true,
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    const body = await response.text();
    expect(body).toContain("data:");
    expect(body).toContain("data: [DONE]");
  });

  it("returns CORS headers for OPTIONS requests", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/health`, {
      method: "OPTIONS",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-methods")).toContain("GET");
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("returns 404 for unknown endpoints", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/unknown-endpoint`);
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toBe("Not found");
  });

  it("supports temperature and max_tokens parameters", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3-5-sonnet-20241022",
        messages: [{ role: "user", content: "hello" }],
        temperature: 0.5,
        max_tokens: 100,
      }),
    });

    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.object).toBe("chat.completion");
  });
});

describe("@mroute/api - sessions", () => {
  it("lists sessions", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/sessions`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.sessions).toBeDefined();
    expect(Array.isArray(body.sessions)).toBe(true);
  });

  it("creates a session", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Test Session",
        description: "A test session",
      }),
    });

    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.id).toBeDefined();
    expect(body.title).toBe("Test Session");
  });

  it("returns 404 for non-existent session", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/sessions/non-existent-id`);
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toBe("Session not found");
  });
});

describe("@mroute/api - analytics", () => {
  it("tracks analytics event", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/analytics/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "custom",
        category: "test",
        metadata: { test: true },
      }),
    });

    expect(response.status).toBe(201);

    const body = await response.json();
    expect(body.eventId).toBeDefined();
    expect(body.success).toBe(true);
  });
});

describe("@mroute/api - tasks", () => {
  it("lists tasks", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/tasks`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.tasks).toBeDefined();
    expect(body.stats).toBeDefined();
  });

  it("returns 404 for non-existent task", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/tasks/non-existent-id`);
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toBe("Task not found");
  });
});

describe("@mroute/api - batch jobs", () => {
  it("lists batch jobs", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/batch/jobs`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.jobs).toBeDefined();
    expect(body.stats).toBeDefined();
  });

  it("returns 404 for non-existent batch job", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/batch/jobs/non-existent-id`);
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toBe("Batch job not found");
  });
});

describe("@mroute/api - MCP", () => {
  it("returns 404 for unknown MCP endpoints", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/mcp/unknown`);
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toContain("MCP");
    expect(body.error).toContain("not found");
  });
});

describe("@mroute/api - compact", () => {
  it("returns compaction strategies", async () => {
    const { baseUrl } = await startTestServer();

    const response = await fetch(`${baseUrl}/api/compact/strategies`);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.strategies).toBeDefined();
    expect(Array.isArray(body.strategies)).toBe(true);
    expect(body.defaultStrategy).toBe("session-memory");
  });
});
