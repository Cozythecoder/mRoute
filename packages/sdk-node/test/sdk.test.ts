import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { MRoute } from "../src/index";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json"
    }
  });
}

function createModelsDevCatalog(entries: Record<string, unknown>): Response {
  return createJsonResponse(entries);
}

describe("mroute Node SDK", () => {
  it("lists free models from the core discovery layer", async () => {
    const fetchImpl = vi.fn(async () =>
      createJsonResponse({
        data: [
          {
            id: "mroute/free-model:free",
            name: "Free",
            pricing: { prompt: "0", completion: "0" },
            context_length: 32000,
            architecture: {
              input_modalities: ["text"],
              output_modalities: ["text"]
            },
            supported_parameters: []
          }
        ]
      })
    );
    const client = new MRoute({
      fetchImpl,
      baseUrl: "https://example.test/list"
    });

    const models = await client.listFreeModels({ refresh: true });

    expect(models).toHaveLength(1);
    expect(models[0]?.id).toBe("mroute/free-model:free");
    expect(models[0]?.routeId).toBe("openrouter/mroute/free-model:free");
  });

  it("auto-picks a free model for chat requests", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/models")) {
        return createJsonResponse({
          data: [
            {
              id: "mroute/free-model:free",
              name: "Free",
              pricing: { prompt: "0", completion: "0" },
              context_length: 64000,
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"]
              },
              supported_parameters: ["tools"]
            }
          ]
        });
      }

      return createJsonResponse({
        id: "chatcmpl_123",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "hello"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      apiKey: "test-key",
      fetchImpl,
      baseUrl: "https://example.test/chat"
    });

    const response = await client.chat({
      messages: [{ role: "user", content: "Hello" }],
      tools: true
    });

    expect(response.model).toBe("mroute/free-model:free");
  });

  it("supports provider/model route IDs for Google AI Studio compatible chat", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-google-route-"));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === "https://models.dev/api.json") {
        return createModelsDevCatalog({
          google: {
            id: "google",
            env: ["GEMINI_API_KEY"],
            name: "Google",
            doc: "https://ai.google.dev/gemini-api/docs/pricing",
            models: {
              "gemini-2.5-flash": {
                id: "gemini-2.5-flash",
                name: "Gemini 2.5 Flash",
                tool_call: true,
                modalities: {
                  input: ["text", "image"],
                  output: ["text"]
                },
                limit: {
                  context: 1048576,
                  output: 65536
                },
                cost: {
                  input: 0.15,
                  output: 0.6
                }
              }
            }
          }
        });
      }

      return createJsonResponse({
        id: "chatcmpl_google",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "hello from gemini"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      fetchImpl,
      stateDir,
      providers: {
        "google-ai-studio": {
          apiKey: "gemini-test-key",
          baseUrl: "https://example.test/google"
        }
      },
      config: {
        security: {
          mode: "standard"
        }
      }
    });

    try {
      const response = await client.chat({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: "Hello" }]
      });

      expect(response.model).toBe("gemini-2.5-flash");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("uses the configured default route when chat is called without an explicit model", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === "https://models.dev/api.json") {
        return createModelsDevCatalog({
          google: {
            id: "google",
            env: ["GEMINI_API_KEY"],
            name: "Google",
            doc: "https://ai.google.dev/gemini-api/docs/pricing",
            models: {
              "gemini-2.5-flash": {
                id: "gemini-2.5-flash",
                name: "Gemini 2.5 Flash",
                tool_call: true,
                modalities: {
                  input: ["text", "image"],
                  output: ["text"]
                },
                limit: {
                  context: 1048576,
                  output: 65536
                },
                cost: {
                  input: 0.15,
                  output: 0.6
                }
              }
            }
          }
        });
      }

      return createJsonResponse({
        id: "chatcmpl_google_default",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "default config route"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      fetchImpl,
      config: {
        model: "google/gemini-2.5-flash",
        provider: {
          google: {
            apiKey: "gemini-test-key",
            baseUrl: "https://example.test/google"
          }
        }
      }
    });

    const response = await client.chat({
      messages: [{ role: "user", content: "Hello" }]
    });

    expect(response.model).toBe("gemini-2.5-flash");
  });

  it("rejects explicit paid models before sending chat requests", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.endsWith("/models")) {
        return createJsonResponse({
          data: [
            {
              id: "mroute/paid-model",
              name: "Paid",
              pricing: { prompt: "1", completion: "1" },
              context_length: 32000,
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"]
              },
              supported_parameters: []
            }
          ]
        });
      }

      return createJsonResponse({});
    });
    const client = new MRoute({
      apiKey: "test-key",
      fetchImpl,
      baseUrl: "https://example.test/paid"
    });

    await expect(
      client.chat({
        model: "mroute/paid-model",
        messages: [{ role: "user", content: "Hello" }]
      })
    ).rejects.toThrow('Model "mroute/paid-model" is not classified as free by mRoute.');
  });

  it("supports explicit Models.dev route IDs for executable providers outside the free catalog", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-openai-route-"));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === "https://models.dev/api.json") {
        return createModelsDevCatalog({
          openai: {
            id: "openai",
            env: ["OPENAI_API_KEY"],
            npm: "@ai-sdk/openai-compatible",
            api: "https://api.openai.example/v1",
            name: "OpenAI",
            doc: "https://platform.openai.com/docs/models",
            models: {
              "gpt-5.4-mini": {
                id: "gpt-5.4-mini",
                name: "GPT-5.4 Mini",
                tool_call: true,
                modalities: {
                  input: ["text", "image"],
                  output: ["text"]
                },
                limit: {
                  context: 400000,
                  output: 128000
                },
                cost: {
                  input: 0.25,
                  output: 2
                }
              }
            }
          }
        });
      }

      return createJsonResponse({
        id: "chatcmpl_openai",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "hello from openai"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      fetchImpl,
      stateDir,
      providers: {
        openai: {
          apiKey: "openai-test-key"
        }
      },
      config: {
        security: {
          mode: "standard"
        }
      }
    });

    try {
      const response = await client.chat({
        model: "openai/gpt-5.4-mini",
        messages: [{ role: "user", content: "Hello" }]
      });

      expect(response.model).toBe("gpt-5.4-mini");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("reuses cached chat responses when the same request is repeated", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/models")) {
        return createJsonResponse({
          data: [
            {
              id: "cached/free-model:free",
              name: "Cached",
              pricing: { prompt: "0", completion: "0" },
              context_length: 32000,
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"]
              },
              supported_parameters: []
            }
          ]
        });
      }

      return createJsonResponse({
        id: "chatcmpl_cached",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "cached once"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      apiKey: "test-key",
      fetchImpl,
      baseUrl: "https://example.test/cache",
      llmCache: {
        backend: "memory",
        ttlMs: 60_000
      }
    });

    const first = await client.chat({
      messages: [{ role: "user", content: "hello" }]
    });
    const second = await client.chat({
      messages: [{ role: "user", content: "hello" }]
    });

    expect(first.choices[0]?.message.content).toBe("cached once");
    expect(second.choices[0]?.message.content).toBe("cached once");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("includes generation parameters in cache identity", async () => {
    let sequence = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/models")) {
        return createJsonResponse({
          data: [
            {
              id: "mroute/free-model:free",
              name: "Free",
              pricing: { prompt: "0", completion: "0" },
              context_length: 32000,
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"]
              },
              supported_parameters: []
            }
          ]
        });
      }

      sequence += 1;
      return createJsonResponse({
        id: `chatcmpl_${sequence}`,
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: `variant ${sequence}`
            }
          }
        ]
      });
    });
    const client = new MRoute({
      apiKey: "test-key",
      fetchImpl,
      baseUrl: "https://example.test/cache-params",
      llmCache: {
        backend: "memory",
        ttlMs: 60_000
      }
    });

    const first = await client.chat({
      messages: [{ role: "user", content: "hello" }],
      temperature: 0.2
    });
    const second = await client.chat({
      messages: [{ role: "user", content: "hello" }],
      temperature: 0.9
    });

    expect(first.choices[0]?.message.content).toBe("variant 1");
    expect(second.choices[0]?.message.content).toBe("variant 2");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("creates and runs a scenario workflow through the SDK", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-state-"));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === "https://models.dev/api.json"
        ? createModelsDevCatalog({
            google: {
              id: "google",
              env: ["GEMINI_API_KEY"],
              name: "Google",
              doc: "https://ai.google.dev/gemini-api/docs/pricing",
              models: {
                "gemini-2.5-flash": {
                  id: "gemini-2.5-flash",
                  name: "Gemini 2.5 Flash",
                  tool_call: true,
                  modalities: {
                    input: ["text", "image"],
                    output: ["text"]
                  },
                  limit: {
                    context: 1048576,
                    output: 65536
                  },
                  cost: {
                    input: 0.15,
                    output: 0.6
                  }
                }
              }
            }
          })
        : createJsonResponse({
            id: "chatcmpl_scenario",
            model: JSON.parse(init?.body as string).model ?? "gemini-2.5-flash",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "scenario completion"
                }
              }
            ]
          })
    );
    const client = new MRoute({
      fetchImpl,
      stateDir,
      providers: {
        "google-ai-studio": {
          apiKey: "gemini-test-key",
          baseUrl: "https://example.test/google"
        }
      },
      config: {
        model: "google/gemini-2.5-flash"
      }
    });

    try {
      const project = await client.createScenarioProject({
        title: "Scenario Lab",
        requirement: "Predict how the story evolves after a leak.",
        seeds: [
          {
            title: "Seed",
            kind: "note",
            content: "Ava Stone and Harbor Committee respond to the leak."
          }
        ]
      });
      const built = await client.buildScenarioWorld(project.id);
      const run = await client.runScenario(project.id, { rounds: 2 });
      const report = await client.generateScenarioReport(run.id);

      expect(built.personas.length).toBeGreaterThan(0);
      expect(run.rounds).toHaveLength(2);
      expect(report.markdown).toContain("Executive Summary");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("falls back to heuristic scenario world building when no provider call succeeds", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-offline-"));
    const fetchImpl = vi.fn(async () => {
      throw new Error("fetch failed");
    });
    const client = new MRoute({
      fetchImpl,
      stateDir
    });

    try {
      const project = await client.createScenarioProject({
        title: "City Council",
        requirement: "Simulate a local dispute after a leak.",
        seeds: [
          {
            title: "Seed",
            kind: "note",
            content: "Alice is the mayor. Bob runs the port authority. Carol leads the union."
          }
        ]
      });
      const built = await client.buildScenarioWorld(project.id);

      expect(built.personas.length).toBeGreaterThan(0);
      expect(built.status).toBe("world_built");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("persists session error state when a provider call fails", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-session-error-"));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "https://models.dev/api.json") {
        return createModelsDevCatalog({
          google: {
            id: "google",
            env: ["GEMINI_API_KEY"],
            api: "https://example.test/google/v1",
            name: "Google",
            doc: "https://ai.google.dev/gemini-api/docs/pricing",
            models: {
              "gemini-2.5-flash": {
                id: "gemini-2.5-flash",
                name: "Gemini 2.5 Flash",
                tool_call: true,
                modalities: {
                  input: ["text"],
                  output: ["text"]
                },
                limit: {
                  context: 1048576,
                  output: 65536
                }
              }
            }
          }
        });
      }

      throw new Error("provider exploded");
    });
    const client = new MRoute({
      fetchImpl,
      stateDir,
      configPath: join(stateDir, "mroute.json"),
      providers: {
        "google-ai-studio": {
          apiKey: "gemini-test-key",
          baseUrl: "https://example.test/google"
        }
      },
      config: {
        security: {
          mode: "standard"
        }
      }
    });

    try {
      const session = await client.createSession({
        model: "google/gemini-2.5-flash",
        provider: "google-ai-studio"
      });

      await expect(
        client.sendSessionMessage(session.id, {
          content: "hello"
        })
      ).rejects.toThrow("provider exploded");

      const updated = await client.getSession(session.id);
      expect(updated?.status).toBe("error");
      expect(updated?.events.at(-1)?.type).toBe("message.error");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("applies approved outbound hosts to secure-mode policy", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-secure-"));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "https://models.dev/api.json") {
        return createModelsDevCatalog({
          google: {
            id: "google",
            env: ["GEMINI_API_KEY"],
            api: "https://blocked.example/google/v1",
            name: "Google",
            doc: "https://ai.google.dev/gemini-api/docs/pricing",
            models: {
              "gemini-2.5-flash": {
                id: "gemini-2.5-flash",
                name: "Gemini 2.5 Flash",
                tool_call: true,
                modalities: {
                  input: ["text"],
                  output: ["text"]
                },
                limit: {
                  context: 1048576,
                  output: 65536
                }
              }
            }
          }
        });
      }

      return createJsonResponse({
        id: "chatcmpl_google_secure",
        model: JSON.parse(init?.body as string).model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "secure chat"
            }
          }
        ]
      });
    });
    const client = new MRoute({
      fetchImpl,
      stateDir,
      configPath: join(stateDir, "mroute.json"),
      providers: {
        "google-ai-studio": {
          apiKey: "gemini-test-key",
          baseUrl: "https://blocked.example/google"
        }
      },
      config: {
        security: {
          mode: "standard"
        }
      }
    });

    try {
      await client.setSecureMode("secure");

      await expect(
        client.chat({
          model: "google/gemini-2.5-flash",
          messages: [{ role: "user", content: "Hello" }]
        })
      ).rejects.toThrow(/Approval required/);

      const approval = (await client.listApprovals({ status: "pending" }))[0];
      expect(approval?.target).toBe("blocked.example");

      await client.resolveApproval(approval!.id, "approved");

      const response = await client.chat({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: "Hello" }]
      });

      expect(response.choices[0]?.message.content).toBe("secure chat");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("requires filesystem approval for plugin paths outside the secure policy", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-fs-"));
    const pluginDir = await mkdtemp(join(tmpdir(), "mroute-plugin-"));
    const fetchImpl = vi.fn(async () => createModelsDevCatalog({}));
    const client = new MRoute({
      fetchImpl,
      stateDir,
      configPath: join(stateDir, "mroute.json"),
      config: {
        security: {
          mode: "secure"
        }
      }
    });

    try {
      await mkdir(pluginDir, { recursive: true });
      await writeFile(
        join(pluginDir, "mroute.plugin.json"),
        JSON.stringify({ name: "tmp-plugin", version: "0.1.0" }, null, 2),
        "utf8"
      );

      await expect(client.installPlugin(pluginDir)).rejects.toThrow(/Approval required for filesystem path/);

      const approval = (await client.listApprovals({ status: "pending" }))[0];
      expect(approval?.kind).toBe("filesystem");

      await client.resolveApproval(approval!.id, "approved");
      const plugin = await client.installPlugin(pluginDir);

      expect(plugin.id).toBe("tmp-plugin");
    } finally {
      await rm(pluginDir, { recursive: true, force: true });
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("requires shell approval in secure mode and executes approved commands", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-shell-"));
    const client = new MRoute({
      fetchImpl: vi.fn(async () => createModelsDevCatalog({})),
      stateDir,
      configPath: join(stateDir, "mroute.json"),
      config: {
        security: {
          mode: "secure"
        }
      }
    });

    try {
      await expect(client.runShellCommand("node -e \"process.stdout.write('ready')\"")).rejects.toThrow(
        /Approval required for shell command/
      );

      const approval = (await client.listApprovals({ status: "pending" }))[0];
      expect(approval?.kind).toBe("shell");

      await client.resolveApproval(approval!.id, "approved");
      const result = await client.runShellCommand("node -e \"process.stdout.write('ready')\"");

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBe("ready");
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("denies blocked shell patterns in secure mode", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-shell-block-"));
    const client = new MRoute({
      fetchImpl: vi.fn(async () => createModelsDevCatalog({})),
      stateDir,
      configPath: join(stateDir, "mroute.json"),
      config: {
        security: {
          mode: "secure"
        }
      }
    });

    try {
      await expect(client.runShellCommand("rm -rf /tmp/mroute-nope")).rejects.toThrow(/denied shell command/);
      expect(await client.listApprovals({ status: "pending" })).toHaveLength(0);
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });

  it("serializes concurrent registry mutations without dropping records", async () => {
    const stateDir = await mkdtemp(join(tmpdir(), "mroute-sdk-registry-"));
    const client = new MRoute({
      fetchImpl: vi.fn(async () => createModelsDevCatalog({})),
      stateDir,
      configPath: join(stateDir, "mroute.json")
    });

    try {
      await Promise.all([
        client.connectChannel("slack"),
        client.connectChannel("discord"),
        client.pairNode("Builder", "local"),
        client.pairNode("Runner", "remote"),
        client.installPlugin("@demo/one"),
        client.installPlugin("@demo/two"),
        client.resolveApproval(
          (
            await client.createApproval({
              kind: "network",
              target: "example.com",
              reason: "test"
            })
          ).id,
          "approved"
        ),
        client.createApproval({
          kind: "filesystem",
          target: "/tmp/demo",
          reason: "test"
        })
      ]);

      expect(await client.listChannels()).toHaveLength(2);
      expect(await client.listNodes()).toHaveLength(2);
      expect(await client.listPlugins()).toHaveLength(2);
      expect(await client.listApprovals()).toHaveLength(2);
    } finally {
      await rm(stateDir, { recursive: true, force: true });
    }
  });
});
