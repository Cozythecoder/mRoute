import { MRoute } from "mroute";

async function main() {
  const client = new MRoute({
    apiKey: process.env.OPENROUTER_API_KEY
  });

  const freeModels = await client.listFreeModels({ refresh: true });
  const picked = await client.pickModel({
    modality: "text",
    tools: false,
    minContext: 32000,
    refresh: true
  });

  const response = await client.chat({
    messages: [
      {
        role: "user",
        content: "Reply with exactly: ok"
      }
    ]
  });

  console.log(
    JSON.stringify(
      {
        freeModelCount: freeModels.length,
        pickedModel: picked?.id ?? null,
        chatModel: response.model,
        answer: response.choices[0]?.message.content ?? null
      },
      null,
      2
    )
  );
}

void main();
