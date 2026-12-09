// `pdnd-dc doctor`: reports which prerequisites are present, so a consumer learns
// what the full workflow needs before a command fails on it. Adapter layer.
import type { CliIo, CommandResult, CommandRunner } from "../cli-io.ts";
import { plural } from "../findings.ts";
import { INSTALL_HINT, PDND_CLI } from "../pdnd-cli.ts";

interface Prerequisite {
  label: string;
  command: string;
  args: string[];
  hint: string;
}

const PREREQUISITES: Prerequisite[] = [
  {
    label: "git",
    command: "git",
    args: ["--version"],
    hint: "Install git: `pdnd-dc breaking` reads the reference version of the contract from it.",
  },
  {
    label: PDND_CLI,
    command: PDND_CLI,
    args: ["--version"],
    hint: `Install the official CLI: ${INSTALL_HINT}.`,
  },
];

export async function runDoctor(io: CliIo, runner: CommandRunner): Promise<number> {
  io.out("Prerequisites\n");
  let missing = 0;

  for (const prerequisite of PREREQUISITES) {
    const result = await probe(prerequisite, runner);
    if (result.code === 0) {
      io.out(`  ok       ${prerequisite.label} ${result.stdout.trim()}`.trimEnd() + "\n");
      continue;
    }
    missing += 1;
    io.out(`  missing  ${prerequisite.label}\n`);
    io.out(`           ${prerequisite.hint}\n`);
  }

  if (missing === 0) {
    io.out("\nAll set. The local checks (`pdnd-dc check`) need nothing else.\n");
    return 0;
  }
  io.out(
    `\n${plural(missing, "missing prerequisite", "missing prerequisites")}. \`pdnd-dc check\` works regardless.\n`,
  );
  return 1;
}

async function probe(
  prerequisite: Prerequisite,
  runner: CommandRunner,
): Promise<CommandResult> {
  try {
    return await runner.run(prerequisite.command, prerequisite.args);
  } catch {
    return { code: 127, stdout: "", stderr: "not found" };
  }
}
