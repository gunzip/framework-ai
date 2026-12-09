// Checks on a CSV example: header against the model fields, and column count on
// every row. Domain layer.
import { parseCsv } from "../csv.ts";
import { finding, type Finding, joinList } from "../findings.ts";

interface CsvContext {
  source: string;
  path: string;
  label: string;
  declared: string[];
  required: string[];
}

export function checkCsvExample(context: CsvContext): Finding[] {
  const rows = parseCsv(context.source);
  if (rows.length === 0) {
    return [
      finding(
        "error",
        "examples",
        "Empty CSV example",
        `\`${context.path}\` (${context.label}) has no rows: add at least the header and one example record.`,
      ),
    ];
  }

  const findings = checkHeader(context, rows[0]!);
  const headerWidth = rows[0]!.length;
  const wrongWidth = rows
    .map((row, index) => ({ index, width: row.length }))
    .filter(({ index, width }) => index > 0 && width !== headerWidth);

  if (wrongWidth.length > 0) {
    findings.push(
      finding(
        "error",
        "examples",
        "CSV rows with a different number of columns than the header",
        `In \`${context.path}\` (${context.label}) the header has ${headerWidth} columns, but ${joinList(
          wrongWidth.map(({ index, width }) => `row ${index + 1} (${width})`),
        )}. Check the unquoted commas.`,
      ),
    );
  }

  return findings;
}

function checkHeader(context: CsvContext, header: string[]): Finding[] {
  const unknown = header.filter((name) => !context.declared.includes(name));
  const missingRequired = context.required.filter((name) => !header.includes(name));
  if (unknown.length === 0 && missingRequired.length === 0) return [];

  const details: string[] = [];
  if (unknown.length > 0) {
    details.push(`columns the model does not declare: ${joinList(unknown)}`);
  }
  if (missingRequired.length > 0) {
    details.push(`missing required columns: ${joinList(missingRequired)}`);
  }
  return [
    finding(
      "error",
      "examples",
      "CSV header does not match the model fields",
      `In \`${context.path}\` (${context.label}) the header is \`${header.join(",")}\`: ${details.join("; ")}.`,
    ),
  ];
}
