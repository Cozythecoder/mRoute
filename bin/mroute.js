#!/usr/bin/env node
/**
 * mRoute CLI - Umbrella entry point
 * Proxies to @mroute/cli for cross-platform compatibility.
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliPath = join(__dirname, '..', 'packages', 'cli', 'dist', 'index.js');
await import(pathToFileURL(cliPath).href);
