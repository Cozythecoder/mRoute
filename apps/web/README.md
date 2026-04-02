# mRoute Web

Nuxt-powered browser workbench for the local mRoute gateway.

## Run locally

```bash
pnpm --filter @mroute/api build
pnpm --filter @mroute/api start
pnpm --filter @mroute/web dev
```

The frontend runs on `http://127.0.0.1:4173` and talks to the gateway at `http://127.0.0.1:8787` by default.

## Current surface

- runtime and security status
- executable provider browsing
- free-model discovery and best-model picking
- live chat through the local gateway
- scenario inventory visibility
