import { MRoute } from "mroute";

async function main(): Promise<void> {
  const client = new MRoute({
    apiKey: process.env.OPENROUTER_API_KEY
  });

  const model = await client.pickModel({ tools: true });

  console.log(model?.id ?? "no model found");
}

void main();
