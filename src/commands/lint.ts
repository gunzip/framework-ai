// `pdnd-dc lint`: validates a contract with the official CLI and relays its
// verdict verbatim. Adapter layer.
import type { CliIo, CommandRunner } from "../cli-io.ts";
import { parseFlags } from "../cli-io.ts";
import { delegate } from "../pdnd-cli.ts";

export async function runLint(
  argv: string[],
  io: CliIo,
  runner: CommandRunner,
): Promise<number> {
  const { files } = parseFlags(argv);
  if (files.length === 0) {
    io.err("Name the file to validate: pdnd-dc lint <file.yaml>\n");
    return 2;
  }
  return delegate(["lint", ...files], io, runner);
}
