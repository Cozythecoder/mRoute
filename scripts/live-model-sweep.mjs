import { MRoute } from "../packages/sdk-node/dist/index.js";

const apiKey = process.env.OPENROUTER_API_KEY;
const baseUrl = (process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/, "");

if (!apiKey) {
  throw new Error("OPENROUTER_API_KEY is required for the live model sweep.");
}

const client = new MRoute({ apiKey, baseUrl });
const models = await client.listFreeModels({ refresh: true });
const prompts = [
  {
    name: "math",
    content: "Solve this exactly and return only the final numeric answer: (37 * 48) + (125 / 5) - 19"
  },
  {
    name: "code",
    content: "Write a JavaScript function named sumEven that returns the sum of even integers in an array."
  }
];

async function runPrompt(modelId, prompt) {
  const startedAt = Date.now();

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          {
            role: "user",
            content: prompt.content
          }
        ]
      }),
      signal: AbortSignal.timeout(25_000)
    });

    const payload = await response.json();

    if (!response.ok) {
      return {
        prompt: prompt.name,
        ok: false,
        durationMs: Date.now() - startedAt,
        error: payload?.error?.message ?? `${response.status} ${response.statusText}`
      };
    }

    return {
      prompt: prompt.name,
      ok: true,
      durationMs: Date.now() - startedAt,
      outputPreview: String(payload?.choices?.[0]?.message?.content ?? "").slice(0, 160)
    };
  } catch (error) {
    return {
      prompt: prompt.name,
      ok: false,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

const tasks = models.flatMap((model) =>
  prompts.map((prompt) => async () => ({
    modelId: model.id,
    result: await runPrompt(model.id, prompt)
  }))
);

const concurrency = 6;
const results = new Map();
let cursor = 0;

async function worker() {
  while (cursor < tasks.length) {
    const index = cursor;
    cursor += 1;
    const task = tasks[index];

    if (!task) {
      continue;
    }

    const { modelId, result } = await task();
    const bucket = results.get(modelId) ?? [];
    bucket.push(result);
    results.set(modelId, bucket);
    process.stdout.write(`tested ${index + 1}/${tasks.length}: ${modelId} (${result.prompt}) -> ${result.ok ? "ok" : "fail"}\n`);
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));

const summary = models.map((model) => ({
  id: model.id,
  tests: (results.get(model.id) ?? []).sort((left, right) => left.prompt.localeCompare(right.prompt))
}));

const failed = summary.filter((entry) => entry.tests.some((test) => !test.ok));

console.log(JSON.stringify({
  modelCount: models.length,
  testedPromptsPerModel: prompts.length,
  failedCount: failed.length,
  failedModels: failed,
  sampleSuccesses: summary.filter((entry) => entry.tests.every((test) => test.ok)).slice(0, 5)
}, null, 2));
