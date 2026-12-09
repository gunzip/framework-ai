#!/usr/bin/env node
import { defaultRunner, runCli } from "./cli.ts";

runCli(
  process.argv.slice(2),
  { out: (text) => process.stdout.write(text), err: (text) => process.stderr.write(text) },
  { run: defaultRunner },
).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`Errore inatteso: ${(error as Error).message}\n`);
    process.exitCode = 2;
  },
);
