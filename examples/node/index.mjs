import { MRoute } from "mroute";

async function main() {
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
    messages: [{ role: "user", content: "Reply with exactly: ok" }]
  });

  console.log(
    JSON.stringify(
      {
        modelCount: models.length,
        chatModel: response.model,
        answer: response.content ?? null
      },
      null,
      2
    )
  );

  await client.shutdown();
}

void main();
