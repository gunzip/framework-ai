// Behaviour of the pdnd-dc command dispatcher: exit codes, report text and the
// delegation to the official CLI. The external command is injected, so the tests
// never spawn pip or git.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { runCli } from "../src/cli.ts";
import type { CommandResult } from "../src/cli-io.ts";

const cleanPath = fileURLToPath(
  new URL(
    "../plugins/pdnd/skills/pdnd-data-contract/references/example-minimal.yaml",
    import.meta.url,
  ),
);

interface Harness {
  code: number;
  out: string;
  err: string;
}

async function cli(
  argv: string[],
  options: {
    run?: (command: string, args: string[]) => Promise<CommandResult>;
  } = {},
): Promise<Harness> {
  let out = "";
  let err = "";
  const code = await runCli(
    argv,
    { out: (text) => (out += text), err: (text) => (err += text) },
    {
      run:
        options.run ??
        (async () => {
          throw new Error("no external command expected in this test");
        }),
    },
  );
  return { code, out, err };
}

async function workspace(files: Record<string, string>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "pdnd-dc-"));
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(directory, name), content, "utf8");
  }
  return directory;
}

async function cleanSource(): Promise<string> {
  return await readFile(cleanPath, "utf8");
}

test("without a command it prints the help and exits 2", async () => {
  const result = await cli([]);
  assert.equal(result.code, 2);
  assert.match(result.err, /check/);
});

test("an unknown command exits 2", async () => {
  const result = await cli(["shutdown"]);
  assert.equal(result.code, 2);
  assert.match(result.err, /Unknown command/);
});

test("a clean contract exits 0 and says so", async () => {
  const result = await cli(["check", cleanPath]);
  assert.equal(result.code, 0);
  assert.match(result.out, /no issues found/i);
});

test("a contract with errors exits 1 and prints the findings", async () => {
  const directory = await workspace({
    "broken.yaml": (await cleanSource()).replace(
      "  dataset: db_interop.silver_eservice",
      "  dataset: db_interop.silver_eservice_old",
    ),
  });
  try {
    const result = await cli(["check", join(directory, "broken.yaml")]);
    assert.equal(result.code, 1);
    assert.match(result.out, /error/i);
    assert.match(result.out, /eservice_old/);
    assert.match(result.out, /1 error/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("warnings alone exit 0 but are reported", async () => {
  const directory = await workspace({
    "warning.yaml": (await cleanSource()).replace(
      "    format: json\n    delimiter: new_line",
      "    format: json",
    ),
  });
  try {
    const result = await cli(["check", join(directory, "warning.yaml")]);
    assert.equal(result.code, 0);
    assert.match(result.out, /warning/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("--json prints a parsable document with the summary", async () => {
  const result = await cli(["check", "--json", cleanPath]);
  assert.equal(result.code, 0);
  const payload = JSON.parse(result.out);
  assert.equal(payload.summary.errors, 0);
  assert.equal(payload.summary.warnings, 0);
  assert.equal(payload.files[0].file.endsWith("example-minimal.yaml"), true);
  assert.deepEqual(payload.files[0].findings, []);
});

test("--json on a broken contract reports severity and area", async () => {
  const directory = await workspace({
    "broken.yaml": (await cleanSource()).replace(
      "  dataset: db_interop.silver_eservice",
      "  dataset: db_interop.silver_eservice_old",
    ),
  });
  try {
    const result = await cli(["check", "--json", join(directory, "broken.yaml")]);
    assert.equal(result.code, 1);
    const payload = JSON.parse(result.out);
    assert.equal(payload.summary.errors, 1);
    assert.equal(payload.files[0].findings[0].severity, "error");
    assert.equal(payload.files[0].findings[0].area, "quality");
    assert.equal(payload.warningsAsErrors, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a missing file exits 2 and explains the problem", async () => {
  const result = await cli(["check", "/tmp/this-file-does-not-exist.yaml"]);
  assert.equal(result.code, 2);
  assert.match(result.err, /not found/);
});

test("invalid YAML exits 2", async () => {
  const directory = await workspace({ "broken.yaml": "a:\n  - b: [\n" });
  try {
    const result = await cli(["check", join(directory, "broken.yaml")]);
    assert.equal(result.code, 2);
    assert.match(result.err, /YAML/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("--strict treats warnings as errors", async () => {
  const directory = await workspace({
    "warning.yaml": (await cleanSource()).replace(
      "    format: json\n    delimiter: new_line",
      "    format: json",
    ),
  });
  try {
    const result = await cli(["check", "--strict", join(directory, "warning.yaml")]);
    assert.equal(result.code, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("lint delegates to the official CLI and relays its verdict", async () => {
  const calls: string[][] = [];
  const result = await cli(["lint", cleanPath], {
    run: async (command, args) => {
      calls.push([command, ...args]);
      return { code: 0, stdout: "Contract is valid\n", stderr: "" };
    },
  });
  assert.equal(result.code, 0);
  assert.deepEqual(calls[0]!.slice(0, 2), ["pdnd-data-contract-cli", "lint"]);
  assert.equal(calls[0]!.at(-1), cleanPath);
  assert.match(result.out, /valid/);
});

test("lint forwards the exit code and the error of the official CLI", async () => {
  const result = await cli(["lint", cleanPath], {
    run: async () => ({ code: 3, stdout: "", stderr: "invalid id\n" }),
  });
  assert.equal(result.code, 3);
  assert.match(result.err, /invalid id/);
});

test("lint explains how to install the CLI when it is missing", async () => {
  const result = await cli(["lint", cleanPath], {
    run: async () => {
      throw new Error("spawn pdnd-data-contract-cli ENOENT");
    },
  });
  assert.equal(result.code, 2);
  assert.match(result.err, /pip install pdnd-data-contract-cli/);
  assert.match(
    result.err,
    /git\+https:\/\/github\.com\/pagopa\/pdnd-data-contract-cli/,
  );
});

test("breaking compares the file with the reference version read from git", async () => {
  const directory = await workspace({ "contract.yaml": "id: new\n" });
  const calls: string[][] = [];
  try {
    const result = await cli(
      ["breaking", "HEAD~1", join(directory, "contract.yaml")],
      {
        run: async (command, args) => {
          calls.push([command, ...args]);
          if (command === "git") {
            return { code: 0, stdout: "id: old\n", stderr: "" };
          }
          const [oldFile, newFile] = args.slice(1) as [string, string];
          return {
            code: 1,
            stdout: `Compared ${await readFile(oldFile, "utf8")} -> ${await readFile(newFile, "utf8")}\n`,
            stderr: "",
          };
        },
      },
    );
    assert.deepEqual(calls[0]!.slice(0, 2), ["git", "show"]);
    assert.match(calls[0]!.at(-1)!, /^HEAD~1:/);
    assert.equal(result.code, 1);
    assert.match(result.out, /old/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("breaking compares two files when the first argument is an existing file", async () => {
  const directory = await workspace({
    "contract-v1.yaml": "version: 1\n",
    "contract-v2.yaml": "version: 2\n",
  });
  const calls: string[][] = [];
  try {
    const result = await cli(
      [
        "breaking",
        join(directory, "contract-v1.yaml"),
        join(directory, "contract-v2.yaml"),
      ],
      {
        run: async (command, args) => {
          calls.push([command, ...args]);
          const [oldFile, newFile] = args.slice(1) as [string, string];
          return {
            code: 1,
            stdout: `Compared ${await readFile(oldFile, "utf8")} -> ${await readFile(newFile, "utf8")}\n`,
            stderr: "",
          };
        },
      },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0]![0], "pdnd-data-contract-cli");
    assert.deepEqual(calls[0]!.slice(1, 3), [
      "breaking",
      join(directory, "contract-v1.yaml"),
    ]);
    assert.equal(result.code, 1);
    assert.match(result.out, /version: 1/);
    assert.match(result.out, /version: 2/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("breaking exits 2 when the baseline cannot be read from git", async () => {
  const result = await cli(["breaking", "HEAD~99", cleanPath], {
    run: async () => ({ code: 128, stdout: "", stderr: "unknown revision\n" }),
  });
  assert.equal(result.code, 2);
  assert.match(result.err, /HEAD~99/);
});

test("doctor reports which prerequisites are missing", async () => {
  const result = await cli(["doctor"], {
    run: async (command) => {
      if (command === "git") {
        return { code: 0, stdout: "git version 2.45.0\n", stderr: "" };
      }
      throw new Error("spawn pdnd-data-contract-cli ENOENT");
    },
  });
  assert.equal(result.code, 1);
  assert.match(result.out, /git/);
  assert.match(result.out, /pdnd-data-contract-cli/);
  assert.match(result.out, /pip install/);
  assert.match(
    result.out,
    /git\+https:\/\/github\.com\/pagopa\/pdnd-data-contract-cli/,
  );
  assert.match(result.out, /Python 3\.10/);
});

// Its own `--version` and `--help` crash on 0.1.9, so a nonzero exit is a
// working install: reporting it missing sent the author to reinstall a CLI that
// was already there.
test("doctor counts an installed CLI whose --version crashes as present", async () => {
  const result = await cli(["doctor"], {
    run: async (command) => {
      if (command === "git") {
        return { code: 0, stdout: "git version 2.45.0\n", stderr: "" };
      }
      return {
        code: 1,
        stdout: "",
        stderr: "PackageNotFoundError: No package metadata was found for datacontract-cli\n",
      };
    },
  });
  assert.equal(result.code, 0);
  assert.match(result.out, /ok\s+pdnd-data-contract-cli \(installed/);
  assert.doesNotMatch(result.out, /missing/);
});
