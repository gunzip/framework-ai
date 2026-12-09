// `pdnd-dc breaking`: obtains the reference version of a contract (from git or
// from another file) and asks the official CLI to compare the two. Adapter layer:
// owns the temporary file and the git lookup.
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { CliIo, CommandResult, CommandRunner } from "../cli-io.ts";
import { parseFlags } from "../cli-io.ts";
import { delegate } from "../pdnd-cli.ts";

export async function runBreaking(
  argv: string[],
  io: CliIo,
  runner: CommandRunner,
): Promise<number> {
  const { files } = parseFlags(argv);
  if (files.length !== 2) {
    io.err("Usage: pdnd-dc breaking <git-ref|old-file> <file.yaml>\n");
    return 2;
  }
  const [reference, file] = files as [string, string];

  if (await isFile(reference)) return await compare(reference, file, io, runner);

  const baseline = await readAtRef(reference, file, runner);
  if (baseline.code !== 0) {
    io.err(
      `Cannot read \`${file}\` at \`${reference}\`:\n${baseline.stderr.trim() || "the reference does not exist"}\nCheck that the ref exists (for example \`git fetch origin\`) and that the path is relative to the repository root.\n`,
    );
    return 2;
  }

  const directory = await mkdtemp(join(tmpdir(), "pdnd-dc-baseline-"));
  try {
    const baselineFile = join(directory, "baseline.yaml");
    await writeFile(baselineFile, baseline.stdout, "utf8");
    return await compare(baselineFile, file, io, runner);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function isFile(path: string): Promise<boolean> {
  const info = await stat(path).catch(() => undefined);
  return info?.isFile() ?? false;
}

async function readAtRef(
  reference: string,
  file: string,
  runner: CommandRunner,
): Promise<CommandResult> {
  try {
    return await runner.run("git", ["show", `${reference}:${file}`]);
  } catch {
    return { code: 127, stdout: "", stderr: "git is not available" };
  }
}

async function compare(
  oldFile: string,
  newFile: string,
  io: CliIo,
  runner: CommandRunner,
): Promise<number> {
  return delegate(["breaking", oldFile, newFile], io, runner);
}
