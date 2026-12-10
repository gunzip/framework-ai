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
  // The official CLI's own `--version` and `--help` crash on 0.1.9, so a nonzero
  // exit still means it is installed: only a failure to spawn means missing.
  installedEvenWhenFailing?: boolean;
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
    installedEvenWhenFailing: true,
  },
];

export async function runDoctor(io: CliIo, runner: CommandRunner): Promise<number> {
  io.out("Prerequisites\n");
  let missing = 0;

  for (const prerequisite of PREREQUISITES) {
    const probe = await probeRun(prerequisite, runner);

    if (!probe.spawned) {
      missing += 1;
      io.out(`  missing  ${prerequisite.label}\n`);
      io.out(`           ${prerequisite.hint}\n`);
      continue;
    }

    if (probe.result.code === 0) {
      io.out(`  ok       ${prerequisite.label} ${probe.result.stdout.trim()}`.trimEnd() + "\n");
      continue;
    }

    if (prerequisite.installedEvenWhenFailing) {
      io.out(`  ok       ${prerequisite.label} (installed; \`${prerequisite.args.join(" ")}\` exits ${probe.result.code}, so the version is unknown)\n`);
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

// A command that cannot be spawned means the prerequisite is missing, not that
// it is broken: the caller separates the two.
async function probeRun(
  prerequisite: Prerequisite,
  runner: CommandRunner,
): Promise<{ spawned: boolean; result: CommandResult }> {
  try {
    return { spawned: true, result: await runner.run(prerequisite.command, prerequisite.args) };
  } catch {
    return { spawned: false, result: { code: 127, stdout: "", stderr: "not found" } };
  }
}
