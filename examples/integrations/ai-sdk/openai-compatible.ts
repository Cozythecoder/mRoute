import { generateText } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const mroute = createOpenAICompatible({
  name: "mroute",
  baseURL: process.env.MROUTE_BASE_URL ?? "http://127.0.0.1:8787/v1",
  apiKey: process.env.MROUTE_GATEWAY_KEY ?? "mroute-local"
});

const result = await generateText({
  model: mroute("google/gemini-2.5-flash"),
  prompt: "Write a TypeScript function that returns the sum of all even numbers in an array."
});

console.log(result.text);
