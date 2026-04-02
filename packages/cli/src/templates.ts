/**
 * Starter templates for mRoute CLI
 * Updated with new provider architecture (no OpenRouter)
 */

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
    description: "Node starter using the mRoute SDK with direct provider connections",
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
      ".env.example": `ANTHROPIC_API_KEY=sk-ant-api03-your-key-here
OPENAI_API_KEY=sk-proj-your-key-here
OLLAMA_BASE_URL=http://localhost:11434
MROUTE_DEFAULT_PROVIDER=anthropic
MROUTE_LOAD_BALANCING=priority
`,
      "index.mjs": `import { MRoute } from "mroute";

// Initialize with environment variables
const client = new MRoute();
await client.initialize();

// List available providers
const providers = client.listProviders();
console.log("Available providers:", providers);

// List available models
const models = await client.listModels();
console.log("Available models:", models.length);

// Chat with specific model
const reply = await client.chat({
  provider: "anthropic",
  model: "claude-3-5-sonnet-20241022",
  messages: [
    {
      role: "user",
      content: "Explain why mRoute is useful in one sentence."
    }
  ]
});

console.log({
  model: reply.model,
  provider: reply.provider,
  cost: reply.cost?.totalCost,
  answer: reply.content
});
`,
      "README.md": `# mRoute Node Starter

## Setup

\`\`\`bash
npm install
cp .env.example .env
# Edit .env with your API keys
\`\`\`

## Run

\`\`\`bash
npm run start
\`\`\`

## Environment Variables

- \`ANTHROPIC_API_KEY\` - For Claude models
- \`OPENAI_API_KEY\` - For GPT models
- \`OLLAMA_BASE_URL\` - For local models (optional)
- \`MROUTE_DEFAULT_PROVIDER\` - Default: \`anthropic\`
- \`MROUTE_LOAD_BALANCING\` - Strategy: \`priority\`, \`cost-based\`, \`latency-based\`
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
dependencies = ["mroute-sdk-python"]
`,
      ".env.example": `ANTHROPIC_API_KEY=sk-ant-api03-your-key-here
OPENAI_API_KEY=sk-proj-your-key-here
OLLAMA_BASE_URL=http://localhost:11434
`,
      "main.py": `from __future__ import annotations

import os
import asyncio
from mroute import MRoute


async def main() -> None:
    # Initialize client
    client = MRoute()
    await client.initialize()

    # List providers
    providers = client.list_providers()
    print(f"Available providers: {providers}")

    # List models
    models = await client.list_models()
    print(f"Available models: {len(models)}")

    # Chat
    reply = await client.chat(
        provider="anthropic",
        model="claude-3-5-sonnet-20241022",
        messages=[{"role": "user", "content": "Explain why mRoute is useful in one sentence."}]
    )
    print(f"Answer: {reply['content']}")
    cost = reply.get('cost', dict()).get('totalCost', 0)
    print("Cost: $" + f"{cost:.4f}")


if __name__ == "__main__":
    asyncio.run(main())
`,
      "README.md": `# mRoute Python Starter

## Setup

\`\`\`bash
pip install mroute-sdk-python
cp .env.example .env
# Edit .env with your API keys
\`\`\`

## Run

\`\`\`bash
python3 main.py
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
                ANTHROPIC_API_KEY: "${ANTHROPIC_API_KEY}",
                OPENAI_API_KEY: "${OPENAI_API_KEY}",
                MROUTE_DEFAULT_PROVIDER: "anthropic"
              }
            }
          }
        },
        null,
        2
      )}\n`,
      "README.md": `# mRoute MCP Starter

Point your MCP client at \`mcp-config.json\` and set environment variables before starting the server.

## Environment Variables

- \`ANTHROPIC_API_KEY\` - For Claude models
- \`OPENAI_API_KEY\` - For GPT models (fallback)
- \`MROUTE_DEFAULT_PROVIDER\` - Default: \`anthropic\`
`
    }
  }
};

export function renderInitSummary(template: StarterTemplate, targetDir: string): string {
  return [
    `Initialized mRoute starter in ${targetDir}`,
    `template: ${template.name}`,
    `description: ${template.description}`,
    ``,
    `Next steps:`,
    `  1. cp ${targetDir}/.env.example ${targetDir}/.env`,
    `  2. Edit .env with your API keys`,
    `  3. See README.md for usage`
  ].join("\n");
}
