// Dispatches `pdnd-dc` argv to one command. Adapter layer: the single place that
// decides the process exit code (0 clean, 1 findings, 2 usage or prerequisite).
import type { CliIo, CommandRunner } from "./cli-io.ts";
import { runBreaking } from "./commands/breaking.ts";
import { runCheck } from "./commands/check.ts";
import { runDoctor } from "./commands/doctor.ts";
import { runLint } from "./commands/lint.ts";

const HELP = `pdnd-dc — checks and utilities for PDND data contracts

Usage:
  pdnd-dc check [--json] [--strict] <file.yaml...>
      Runs the local structural checks (model, Avro, examples, partitioning,
      quality, servicelevels). Exits 0 with no errors, 1 with errors, 2 when a
      file cannot be read.
      --strict treats warnings as errors.

  pdnd-dc lint <file.yaml>
      Delegates validation to the official CLI (pdnd-data-contract-cli lint).

  pdnd-dc breaking <git-ref|old-file> <file.yaml>
      Compares two versions with pdnd-data-contract-cli breaking.
      The first argument is a git ref (for example origin/main) or a .yaml file.

  pdnd-dc doctor
      Reports the prerequisites: git and pdnd-data-contract-cli.

The local checks need no network and no API key.
`;

export async function runCli(
  argv: string[],
  io: CliIo,
  runner: CommandRunner,
): Promise<number> {
  const [command, ...rest] = argv;
  if (!command) {
    io.err(HELP);
    return 2;
  }

  switch (command) {
    case "check":
      return await runCheck(rest, io);
    case "lint":
      return await runLint(rest, io, runner);
    case "breaking":
      return await runBreaking(rest, io, runner);
    case "doctor":
      return await runDoctor(io, runner);
    case "--help":
    case "-h":
    case "help":
      io.out(HELP);
      return 0;
    default:
      io.err(`Unknown command: ${command}\n\n${HELP}`);
      return 2;
  }
}
