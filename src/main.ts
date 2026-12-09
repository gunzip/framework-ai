#!/usr/bin/env node
// Entry point of the bundled CLI. It is the only module that touches `process`:
// it wires the streams and the child-process runner to the dispatcher, then sets
// the exit code.
import { runCli } from "./cli.ts";
import { spawnRunner } from "./cli-io.ts";
import { errorMessage } from "./errors.ts";

const io = {
  out: (text: string) => {
    process.stdout.write(text);
  },
  err: (text: string) => {
    process.stderr.write(text);
  },
};

runCli(process.argv.slice(2), io, { run: spawnRunner }).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`Unexpected error: ${errorMessage(error)}\n`);
    process.exitCode = 2;
  },
);
