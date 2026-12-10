// What this CLI knows about the official pdnd-data-contract-cli: the package
// name, how to install it and how to report that it is missing. Reference plus
// the single delegation point, so `lint` and `breaking` stay symmetrical.
import type { CliIo, CommandResult, CommandRunner } from "./cli-io.ts";

export const PDND_CLI = "pdnd-data-contract-cli";

// Both install routes need Python 3.10 or newer: on 3.9 pip stops with "requires
// a different Python: 3.9.x not in '>=3.10'". `uv tool install` takes the
// interpreter as an argument and keeps the CLI off the system environment.
export const INSTALL_HINT =
  "`pip install pdnd-data-contract-cli` from the PagoPA package index, " +
  'or from source: `pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"`; ' +
  "both need Python 3.10 or newer, and with an older interpreter " +
  '`uv tool install --python 3.12 "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"` installs it in its own environment';

// A command that cannot be spawned means the prerequisite is missing, not that
// the contract is wrong: the caller exits 2 and the report stays untouched.
export async function delegate(
  argv: string[],
  io: CliIo,
  runner: CommandRunner,
): Promise<number> {
  let result: CommandResult;
  try {
    result = await runner.run(PDND_CLI, argv);
  } catch {
    io.err(missingCliMessage());
    return 2;
  }
  io.out(result.stdout);
  io.err(result.stderr);
  return result.code;
}

export function missingCliMessage(): string {
  return `The official CLI is not installed or not on PATH.\nInstall it: ${INSTALL_HINT}.\nThen retry, or use \`pdnd-dc check\`, which needs no dependency.\n`;
}
