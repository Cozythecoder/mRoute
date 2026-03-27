#!/usr/bin/env node
import { run } from "@mroute/cli";

const args = process.argv.slice(2);
const forwarded = args[0] === "init" ? args : ["init", ...args];

run(forwarded).then((exitCode) => {
  process.exitCode = exitCode;
}).catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
