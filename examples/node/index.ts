import { MRoute } from "mroute";

async function main(): Promise<void> {
  const client = new MRoute();
  await client.initialize();

  // List available providers
  const providers = client.listProviders();
  console.log("Available providers:", providers);

  // List available models
  const models = await client.listModels();
  console.log("Available models:", models.slice(0, 5), "...");

  // Send a chat request using a specific model
  const response = await client.chat({
    messages: [{ role: "user", content: "Hello!" }],
    model: "claude-3-haiku-20240307",
    provider: "anthropic"
  });

  console.log("Response:", response.content ?? "No response");

  await client.shutdown();
}

void main();
