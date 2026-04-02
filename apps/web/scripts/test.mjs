import { access } from "node:fs/promises";
import { resolve } from "node:path";

const base = resolve(process.cwd());

await access(resolve(base, "nuxt.config.ts"));
await access(resolve(base, "tsconfig.json"));
await access(resolve(base, "app/app.vue"));
await access(resolve(base, "app/components/ui/AppPanel.vue"));
await access(resolve(base, "app/components/ui/AppStat.vue"));
await access(resolve(base, "app/pages/index.vue"));
await access(resolve(base, "app/assets/css/main.css"));
await access(resolve(base, "public/assets/rate-limit-study.svg"));
