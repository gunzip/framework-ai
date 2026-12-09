import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkContract } from "./check.ts";
import { ContractParseError, parseContract } from "./contract.ts";
import type { Finding } from "./findings.ts";

export interface CliIo {
  out(text: string): void;
  err(text: string): void;
}

export interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface CliDeps {
  run(command: string, args: string[]): Promise<CommandResult>;
}

const HELP = `pdnd-dc — controlli e utilità per i data contract PDND

Uso:
  pdnd-dc check [--json] [--strict] <file.yaml...>
      Esegue i controlli strutturali locali (modello, Avro, esempi,
      partizionamento, quality, servicelevels). Esce con 0 se non ci sono
      errori, 1 se ci sono errori, 2 se il file non è leggibile.
      --strict considera gli avvisi come errori.

  pdnd-dc lint <file.yaml>
      Delega la validazione alla CLI ufficiale (pdnd-data-contract-cli lint).

  pdnd-dc breaking <old> <file.yaml>
      Confronta due versioni con pdnd-data-contract-cli breaking.
      <old> è un ref git (per esempio origin/main) o un file .yaml.

  pdnd-dc doctor
      Verifica i prerequisiti: git e pdnd-data-contract-cli.

Controlli locali: nessuna rete, nessuna chiave API.
`;

const CLI_PACKAGE = "pdnd-data-contract-cli";

export async function runCli(
  argv: string[],
  io: CliIo,
  deps: CliDeps,
): Promise<number> {
  const [command, ...rest] = argv;
  if (!command) {
    io.err(HELP);
    return 2;
  }

  switch (command) {
    case "check":
      return runCheck(rest, io);
    case "lint":
      return runLint(rest, io, deps);
    case "breaking":
      return runBreaking(rest, io, deps);
    case "doctor":
      return runDoctor(io, deps);
    case "--help":
    case "-h":
    case "help":
      io.out(HELP);
      return 0;
    default:
      io.err(`Comando sconosciuto: ${command}\n\n${HELP}`);
      return 2;
  }
}

function parseFlags(args: string[]): { positional: string[]; json: boolean; strict: boolean } {
  const positional: string[] = [];
  let json = false;
  let strict = false;
  for (const arg of args) {
    if (arg === "--json") json = true;
    else if (arg === "--strict") strict = true;
    else positional.push(arg);
  }
  return { positional, json, strict };
}

interface FileReport {
  file: string;
  findings: Finding[];
  errors: number;
  warnings: number;
}

function runCheck(args: string[], io: CliIo): number {
  const { positional, json, strict } = parseFlags(args);
  if (positional.length === 0) {
    io.err("Specifica almeno un file da controllare.\n");
    return 2;
  }

  const reports: FileReport[] = [];
  for (const file of positional) {
    let source: string;
    try {
      source = readFileSync(file, "utf8");
    } catch {
      io.err(`File non trovato o non leggibile: ${file}\n`);
      return 2;
    }

    let findings: Finding[];
    try {
      findings = checkContract(parseContract(source));
    } catch (error) {
      if (error instanceof ContractParseError) {
        io.err(`${file}: ${error.message}\n`);
        return 2;
      }
      throw error;
    }

    const errors = findings.filter((finding) => finding.severity === "error").length;
    reports.push({
      file,
      findings,
      errors,
      warnings: findings.length - errors,
    });
  }

  const errors = reports.reduce((total, report) => total + report.errors, 0);
  const warnings = reports.reduce((total, report) => total + report.warnings, 0);
  const failed = errors > 0 || (strict && warnings > 0);

  if (json) {
    io.out(
      `${JSON.stringify(
        {
          files: reports,
          summary: { files: reports.length, errors, warnings },
          warningsAsErrors: strict,
        },
        null,
        2,
      )}\n`,
    );
    return failed ? 1 : 0;
  }

  for (const report of reports) {
    if (report.findings.length === 0) {
      io.out(`${report.file}: nessun problema\n`);
      continue;
    }
    io.out(`${report.file}\n`);
    for (const finding of report.findings) {
      const label = finding.severity === "error" ? "errore" : "avviso";
      io.out(`  ${label} [${finding.area}] ${finding.title}\n`);
      io.out(`    ${finding.detail}\n`);
    }
  }

  if (errors === 0 && warnings === 0) return 0;
  io.out(`\nRiepilogo: ${plural(errors, "errore", "errori")}, ${plural(warnings, "avviso", "avvisi")}\n`);
  return failed ? 1 : 0;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

async function runLint(args: string[], io: CliIo, deps: CliDeps): Promise<number> {
  const { positional } = parseFlags(args);
  if (positional.length === 0) {
    io.err("Specifica il file da validare: pdnd-dc lint <file.yaml>\n");
    return 2;
  }

  let result: CommandResult;
  try {
    result = await deps.run(CLI_PACKAGE, ["lint", ...positional]);
  } catch {
    io.err(missingCli());
    return 2;
  }

  io.out(result.stdout);
  io.err(result.stderr);
  return result.code;
}

async function runBreaking(args: string[], io: CliIo, deps: CliDeps): Promise<number> {
  const { positional } = parseFlags(args);
  if (positional.length !== 2) {
    io.err("Uso: pdnd-dc breaking <ref> <file.yaml>\n");
    return 2;
  }
  const [reference, file] = positional as [string, string];

  if (existsSync(reference)) {
    return await delegateBreaking(reference, file, io, deps);
  }

  let baseline: CommandResult;
  try {
    baseline = await deps.run("git", ["show", `${reference}:${file}`]);
  } catch {
    baseline = { code: 127, stdout: "", stderr: "git non disponibile" };
  }
  if (baseline.code !== 0) {
    io.err(
      `Non riesco a leggere la versione di \`${file}\` in \`${reference}\`:\n${baseline.stderr || "riferimento inesistente"}\nVerifica che il ref esista (per esempio \`git fetch origin\`) e che il path sia relativo alla radice del repository.\n`,
    );
    return 2;
  }

  const directory = mkdtempSync(join(tmpdir(), "pdnd-dc-baseline-"));
  const baselineFile = join(directory, "baseline.yaml");
  try {
    writeFileSync(baselineFile, baseline.stdout, "utf8");
    return await delegateBreaking(baselineFile, file, io, deps);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function delegateBreaking(
  oldFile: string,
  newFile: string,
  io: CliIo,
  deps: CliDeps,
): Promise<number> {
  let result: CommandResult;
  try {
    result = await deps.run(CLI_PACKAGE, ["breaking", oldFile, newFile]);
  } catch {
    io.err(missingCli());
    return 2;
  }
  io.out(result.stdout);
  io.err(result.stderr);
  return result.code;
}

const CLI_INSTALL_HINT =
  "Installa la CLI ufficiale: `pip install pdnd-data-contract-cli` dall'indice PagoPA, " +
  'oppure dal sorgente: `pip install "pdnd-data-contract-cli @ git+https://github.com/pagopa/pdnd-data-contract-cli@pdnd_datacontract_cli_v0.1.9"`.';

async function runDoctor(io: CliIo, deps: CliDeps): Promise<number> {
  const checks: { label: string; command: string; args: string[]; hint: string }[] = [
    {
      label: "git",
      command: "git",
      args: ["--version"],
      hint: "Installa git: serve per confrontare il contratto con la versione di riferimento.",
    },
    {
      label: CLI_PACKAGE,
      command: CLI_PACKAGE,
      args: ["--version"],
      hint: CLI_INSTALL_HINT,
    },
  ];

  let missing = 0;
  io.out("Prerequisiti\n");
  for (const check of checks) {
    let result: CommandResult;
    try {
      result = await deps.run(check.command, check.args);
    } catch {
      result = { code: 127, stdout: "", stderr: "non trovato" };
    }
    if (result.code === 0) {
      io.out(`  ok       ${check.label} ${result.stdout.trim()}`.trimEnd() + "\n");
      continue;
    }
    missing += 1;
    io.out(`  manca    ${check.label}\n`);
    io.out(`           ${check.hint}\n`);
  }

  if (missing === 0) {
    io.out("\nTutto pronto. I controlli locali (pdnd-dc check) non richiedono altro.\n");
    return 0;
  }
  io.out(`\n${plural(missing, "prerequisito mancante", "prerequisiti mancanti")}. pdnd-dc check funziona comunque.\n`);
  return 1;
}

function missingCli(): string {
  return `La CLI ufficiale non è installata o non è nel PATH.\n${CLI_INSTALL_HINT}\nPoi riprova. In alternativa usa \`pdnd-dc check\`, che non richiede dipendenze.\n`;
}

export function defaultRunner(command: string, args: string[]): Promise<CommandResult> {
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
