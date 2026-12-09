// The CLI's I/O surface: where reports go, how an external command is invoked and
// how argv becomes a flag set. Adapter layer; the commands depend on these
// interfaces instead of a terminal or the current process.
import { spawn } from "node:child_process";

export interface CliIo {
  out(text: string): void;
  err(text: string): void;
}

export interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface CommandRunner {
  run(command: string, args: string[]): Promise<CommandResult>;
}

export interface FlagSet {
  files: string[];
  json: boolean;
  strict: boolean;
}

export function parseFlags(args: string[]): FlagSet {
  const files: string[] = [];
  let json = false;
  let strict = false;
  for (const arg of args) {
    if (arg === "--json") json = true;
    else if (arg === "--strict") strict = true;
    else files.push(arg);
  }
  return { files, json, strict };
}

// Output is captured rather than forwarded: `lint` and `breaking` relay the
// official CLI's own report, and the caller decides what reaches the terminal.
export function spawnRunner(
  command: string,
  args: string[],
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}
