// `pdnd-dc check`: reads the contract files, runs the local checks and writes the
// report as text or as JSON. Adapter layer: owns file I/O and the report format.
import { readFile } from "node:fs/promises";

import { checkContract } from "../check.ts";
import type { CliIo } from "../cli-io.ts";
import { parseFlags } from "../cli-io.ts";
import { ContractParseError, parseContract } from "../contract.ts";
import type { Finding } from "../findings.ts";
import { plural } from "../findings.ts";

interface FileReport {
  file: string;
  findings: Finding[];
  errors: number;
  warnings: number;
}

export async function runCheck(argv: string[], io: CliIo): Promise<number> {
  const { files, json, strict } = parseFlags(argv);
  if (files.length === 0) {
    io.err("Name at least one file to check.\n");
    return 2;
  }

  const reports: FileReport[] = [];
  for (const file of files) {
    const report = await reportFor(file, io);
    if (report === undefined) return 2;
    reports.push(report);
  }

  const errors = reports.reduce((total, report) => total + report.errors, 0);
  const warnings = reports.reduce((total, report) => total + report.warnings, 0);
  const failed = errors > 0 || (strict && warnings > 0);

  if (json) writeJson(reports, { errors, warnings, strict }, io);
  else writeText(reports, { errors, warnings }, io);

  return failed ? 1 : 0;
}

async function reportFor(file: string, io: CliIo): Promise<FileReport | undefined> {
  const source = await readSource(file);
  if (source === undefined) {
    io.err(`File not found or not readable: ${file}\n`);
    return undefined;
  }

  try {
    return summarize(file, checkContract(parseContract(source)));
  } catch (error) {
    if (error instanceof ContractParseError) {
      io.err(`${file}: ${error.message}\n`);
      return undefined;
    }
    throw error;
  }
}

async function readSource(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

function summarize(file: string, findings: Finding[]): FileReport {
  const errors = findings.filter((finding) => finding.severity === "error").length;
  return { file, findings, errors, warnings: findings.length - errors };
}

function writeJson(
  reports: FileReport[],
  totals: { errors: number; warnings: number; strict: boolean },
  io: CliIo,
): void {
  const payload = {
    files: reports,
    summary: { files: reports.length, errors: totals.errors, warnings: totals.warnings },
    warningsAsErrors: totals.strict,
  };
  io.out(`${JSON.stringify(payload, null, 2)}\n`);
}

function writeText(
  reports: FileReport[],
  totals: { errors: number; warnings: number },
  io: CliIo,
): void {
  for (const report of reports) {
    if (report.findings.length === 0) {
      io.out(`${report.file}: no issues found\n`);
      continue;
    }
    io.out(`${report.file}\n`);
    for (const finding of report.findings) writeFinding(finding, io);
  }

  if (totals.errors === 0 && totals.warnings === 0) return;
  io.out(
    `\nSummary: ${plural(totals.errors, "error", "errors")}, ${plural(totals.warnings, "warning", "warnings")}\n`,
  );
}

function writeFinding(finding: Finding, io: CliIo): void {
  const label = finding.severity === "error" ? "error" : "warning";
  io.out(`  ${label} [${finding.area}] ${finding.title}\n`);
  io.out(`    ${finding.detail}\n`);
}
