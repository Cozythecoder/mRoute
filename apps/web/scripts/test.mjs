import { access } from "node:fs/promises";
import { resolve } from "node:path";

await import("./build.mjs");

const base = resolve(process.cwd());

await access(resolve(base, "dist/index.html"));
await access(resolve(base, "dist/styles.css"));
await access(resolve(base, "dist/app.js"));
