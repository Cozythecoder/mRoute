export interface StarterTemplate {
  name: "node" | "python" | "mcp";
  description: string;
  files: Record<string, string>;
}

function packageJson(contents: Record<string, unknown>): string {
  return `${JSON.stringify(contents, null, 2)}\n`;
}

export const starterTemplates: Record<StarterTemplate["name"], StarterTemplate> = {
  node: {
    name: "node",
    description: "Node starter using the mRoute SDK",
    files: {
      "package.json": packageJson({
        name: "my-mroute-app",
        private: true,
        type: "module",
        scripts: {
          start: "node index.mjs"
        },
        dependencies: {
          mroute: "^0.1.0"
        }
      }),
      ".env.example": "OPENROUTER_API_KEY=sk-or-v1-your-key-here\n",
      "index.mjs": `import { MRoute } from "mroute";

const client = new MRoute({
  apiKey: process.env.OPENROUTER_API_KEY
});

const freeModels = await client.listFreeModels({ refresh: true });
const picked = await client.pickModel({
  modality: "text",
  tools: true,
  minContext: 32000,
  refresh: true
});
const reply = await client.chat({
  messages: [
    {
      role: "user",
      content: "Explain why mRoute is useful in one sentence."
    }
  ]
});

console.log({
  freeModelCount: freeModels.length,
  pickedModel: picked?.id,
  chatModel: reply.model,
  answer: reply.choices[0]?.message.content
});
`,
      "README.md": `# mRoute Node Starter

## Run

\`\`\`bash
npm install
cp .env.example .env
OPENROUTER_API_KEY=... npm run start
\`\`\`
`
    }
  },
  python: {
    name: "python",
    description: "Python starter using the mRoute SDK",
    files: {
      "pyproject.toml": `[project]
name = "my-mroute-app"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = []
`,
      ".env.example": "OPENROUTER_API_KEY=sk-or-v1-your-key-here\n",
      "main.py": `from __future__ import annotations

import os
import sys
from pathlib import Path

sdk_src = Path(__file__).resolve().parent / "vendor" / "mroute-sdk-python" / "src"
sys.path.insert(0, str(sdk_src))

from mroute import MRoute


def main() -> None:
    client = MRoute(api_key=os.getenv("OPENROUTER_API_KEY"))
    free_models = client.list_free_models(refresh=True)
    picked = client.pick_model(modality="text", tools=True, min_context=32000, refresh=True)
    reply = client.chat(messages=[{"role": "user", "content": "Explain why mRoute is useful in one sentence."}])
    print({
        "free_model_count": len(free_models),
        "picked_model": picked["id"] if picked else None,
        "chat_model": reply["model"],
        "answer": reply["choices"][0]["message"]["content"],
    })


if __name__ == "__main__":
    main()
`,
      "README.md": `# mRoute Python Starter

Copy the Python SDK from this repo into \`vendor/mroute-sdk-python\` or install it once published.

## Run

\`\`\`bash
cp .env.example .env
OPENROUTER_API_KEY=... python3 main.py
\`\`\`
`
    }
  },
  mcp: {
    name: "mcp",
    description: "Minimal MCP client config starter for mRoute",
    files: {
      "mcp-config.json": `${JSON.stringify(
        {
          mcpServers: {
            mroute: {
              command: "npx",
              args: ["@mroute/mcp"],
              env: {
                OPENROUTER_API_KEY: "sk-or-v1-your-key-here"
              }
            }
          }
        },
        null,
        2
      )}\n`,
      "README.md": `# mRoute MCP Starter

Point your MCP client at \`mcp-config.json\` and replace the placeholder API key before starting the server.
`
    }
  }
};

export function renderInitSummary(template: StarterTemplate, targetDir: string): string {
  return [
    `Initialized mRoute starter in ${targetDir}`,
    `template: ${template.name}`,
    `description: ${template.description}`
  ].join("\n");
}
