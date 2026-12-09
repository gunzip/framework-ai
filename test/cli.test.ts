import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { runCli, type CommandResult } from "../src/cli.ts";

const cleanPath = fileURLToPath(new URL("../plugins/pdnd/skills/pdnd-data-contract/references/esempio-minimo.yaml", import.meta.url));

interface Harness {
  code: number;
  out: string;
  err: string;
}

async function cli(
  argv: string[],
  options: { run?: (command: string, args: string[]) => Promise<CommandResult> } = {},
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
          throw new Error("nessun comando esterno atteso in questo test");
        }),
    },
  );
  return { code, out, err };
}

function workspace(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), "pdnd-dc-"));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(directory, name), content, "utf8");
  }
  return directory;
}

test("senza comandi stampa l'aiuto ed esce con 2", async () => {
  const result = await cli([]);
  assert.equal(result.code, 2);
  assert.match(result.err, /check/);
});

test("un comando sconosciuto esce con 2", async () => {
  const result = await cli(["spegniti"]);
  assert.equal(result.code, 2);
  assert.match(result.err, /sconosciuto/);
});

test("un contratto pulito esce con 0 e lo dice", async () => {
  const result = await cli(["check", cleanPath]);
  assert.equal(result.code, 0);
  assert.match(result.out, /nessun problema/i);
});

test("un contratto con errori esce con 1 e stampa i finding", async () => {
  const directory = workspace({
    "rotto.yaml": readFileSync(cleanPath, "utf8").replace(
      "  dataset: eservice",
      "  dataset: eservice_old",
    ),
  });
  try {
    const result = await cli(["check", join(directory, "rotto.yaml")]);
    assert.equal(result.code, 1);
    assert.match(result.out, /errore/i);
    assert.match(result.out, /eservice_old/);
    assert.match(result.out, /1 errore/i);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("solo warning: esce con 0 ma li segnala", async () => {
  const directory = workspace({
    "warning.yaml": readFileSync(cleanPath, "utf8").replace(
      "    format: json\n    delimiter: new_line",
      "    format: json",
    ),
  });
  try {
    const result = await cli(["check", join(directory, "warning.yaml")]);
    assert.equal(result.code, 0);
    assert.match(result.out, /avviso/i);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("--json stampa un documento parsabile con il riepilogo", async () => {
  const result = await cli(["check", "--json", cleanPath]);
  assert.equal(result.code, 0);
  const payload = JSON.parse(result.out);
  assert.equal(payload.summary.errors, 0);
  assert.equal(payload.summary.warnings, 0);
  assert.equal(payload.files[0].file.endsWith("esempio-minimo.yaml"), true);
  assert.deepEqual(payload.files[0].findings, []);
});

test("--json su un contratto rotto riporta severità e area", async () => {
  const directory = workspace({
    "rotto.yaml": readFileSync(cleanPath, "utf8").replace(
      "  dataset: eservice",
      "  dataset: eservice_old",
    ),
  });
  try {
    const result = await cli(["check", "--json", join(directory, "rotto.yaml")]);
    assert.equal(result.code, 1);
    const payload = JSON.parse(result.out);
    assert.equal(payload.summary.errors, 1);
    assert.equal(payload.files[0].findings[0].severity, "error");
    assert.equal(payload.files[0].findings[0].area, "quality");
    assert.equal(payload.warningsAsErrors, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("un file inesistente esce con 2 e spiega il problema", async () => {
  const result = await cli(["check", "/tmp/questo-file-non-esiste.yaml"]);
  assert.equal(result.code, 2);
  assert.match(result.err, /non trovato|non esiste/i);
});

test("un YAML invalido esce con 2", async () => {
  const directory = workspace({ "rotto.yaml": "a:\n  - b: [\n" });
  try {
    const result = await cli(["check", join(directory, "rotto.yaml")]);
    assert.equal(result.code, 2);
    assert.match(result.err, /YAML/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("--strict tratta i warning come errori", async () => {
  const directory = workspace({
    "warning.yaml": readFileSync(cleanPath, "utf8").replace(
      "    format: json\n    delimiter: new_line",
      "    format: json",
    ),
  });
  try {
    const result = await cli(["check", "--strict", join(directory, "warning.yaml")]);
    assert.equal(result.code, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("lint delega alla CLI ufficiale e ne riporta l'esito", async () => {
  const calls: string[][] = [];
  const result = await cli(["lint", cleanPath], {
    run: async (command, args) => {
      calls.push([command, ...args]);
      return { code: 0, stdout: "Contratto valido\n", stderr: "" };
    },
  });
  assert.equal(result.code, 0);
  assert.deepEqual(calls[0]!.slice(0, 2), ["pdnd-data-contract-cli", "lint"]);
  assert.equal(calls[0]!.at(-1), cleanPath);
  assert.match(result.out, /valido/);
});

test("lint propaga l'exit code e l'errore della CLI ufficiale", async () => {
  const result = await cli(["lint", cleanPath], {
    run: async () => ({ code: 3, stdout: "", stderr: "id non valido\n" }),
  });
  assert.equal(result.code, 3);
  assert.match(result.err, /id non valido/);
});

test("lint spiega come installare la CLI quando manca", async () => {
  const result = await cli(["lint", cleanPath], {
    run: async () => {
      throw new Error("spawn pdnd-data-contract-cli ENOENT");
    },
  });
  assert.equal(result.code, 2);
  assert.match(result.err, /pip install pdnd-data-contract-cli/);
  assert.match(result.err, /git\+https:\/\/github\.com\/pagopa\/pdnd-data-contract-cli/);
});

test("breaking confronta il file con la versione di riferimento presa da git", async () => {
  const directory = workspace({ "contract.yaml": "id: nuovo\n" });
  const calls: string[][] = [];
  try {
    const result = await cli(["breaking", "HEAD~1", join(directory, "contract.yaml")], {
      run: async (command, args) => {
        calls.push([command, ...args]);
        if (command === "git") {
          return { code: 0, stdout: "id: vecchio\n", stderr: "" };
        }
        const [oldFile, newFile] = args.slice(1);
        return {
          code: 1,
          stdout: `Confronto ${readFileSync(oldFile!, "utf8")} -> ${readFileSync(newFile!, "utf8")}\n`,
          stderr: "",
        };
      },
    });
    assert.deepEqual(calls[0]!.slice(0, 2), ["git", "show"]);
    assert.match(calls[0]!.at(-1)!, /^HEAD~1:/);
    assert.equal(result.code, 1);
    assert.match(result.out, /vecchio/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("breaking confronta due file quando il primo argomento è un file esistente", async () => {
  const directory = workspace({
    "contratto-v1.yaml": "version: 1\n",
    "contratto-v2.yaml": "version: 2\n",
  });
  const calls: string[][] = [];
  try {
    const result = await cli(
      ["breaking", join(directory, "contratto-v1.yaml"), join(directory, "contratto-v2.yaml")],
      {
        run: async (command, args) => {
          calls.push([command, ...args]);
          const [oldFile, newFile] = args.slice(1);
          return {
            code: 1,
            stdout: `Confronto ${readFileSync(oldFile!, "utf8")} -> ${readFileSync(newFile!, "utf8")}\n`,
            stderr: "",
          };
        },
      },
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0]![0], "pdnd-data-contract-cli");
    assert.deepEqual(calls[0]!.slice(1, 3), [
      "breaking",
      join(directory, "contratto-v1.yaml"),
    ]);
    assert.equal(result.code, 1);
    assert.match(result.out, /version: 1/);
    assert.match(result.out, /version: 2/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("breaking esce con 2 se la baseline non è recuperabile da git", async () => {
  const result = await cli(["breaking", "HEAD~99", cleanPath], {
    run: async () => ({ code: 128, stdout: "", stderr: "unknown revision\n" }),
  });
  assert.equal(result.code, 2);
  assert.match(result.err, /HEAD~99/);
});

test("doctor dice quali prerequisiti mancano", async () => {
  const result = await cli(["doctor"], {
    run: async (command) => {
      if (command === "git") return { code: 0, stdout: "git version 2.45.0\n", stderr: "" };
      return { code: 1, stdout: "", stderr: "not found\n" };
    },
  });
  assert.equal(result.code, 1);
  assert.match(result.out, /git/);
  assert.match(result.out, /pdnd-data-contract-cli/);
  assert.match(result.out, /pip install/);
  assert.match(result.out, /git\+https:\/\/github\.com\/pagopa\/pdnd-data-contract-cli/);
});
