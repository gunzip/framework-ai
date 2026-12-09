// Checks on a JSON example, accepted as a JSON array or as one record per line.
// Compares keys, required fields, value types and the declared ranges. Domain
// layer.
import { z } from "zod";

import { finding, type Finding, joinList } from "../findings.ts";
import { asObject } from "./helpers.ts";

interface JsonContext {
  source: string;
  path: string;
  label: string;
  modelFields: Record<string, unknown>;
  declared: string[];
  required: string[];
}

// The example payload is external input: a list of records or a single record.
const jsonExampleSchema = z.union([
  z.array(z.record(z.string(), z.unknown())),
  z.record(z.string(), z.unknown()),
]);

export function checkJsonExample(context: JsonContext): Finding[] {
  const records = readRecords(context.source);
  if (records.length === 0) {
    return [
      finding(
        "error",
        "examples",
        "JSON example is not readable",
        `\`${context.path}\` (${context.label}) holds no valid JSON record: use a JSON array or one record per line (NDJSON).`,
      ),
    ];
  }

  return [
    ...checkKeys(context, records),
    ...checkRequired(context, records),
    ...checkValues(context, records),
  ];
}

function checkKeys(
  context: JsonContext,
  records: Record<string, unknown>[],
): Finding[] {
  const keys = new Set(records.flatMap((record) => Object.keys(record)));
  const unknown = [...keys].filter((key) => !context.declared.includes(key));
  if (unknown.length === 0) return [];
  return [
    finding(
      "error",
      "examples",
      "Keys in the JSON example that the model does not declare",
      `In \`${context.path}\` (${context.label}) these keys appear but the model does not declare them: ${joinList(unknown)}. Remove them from the example or declare them in the model.`,
    ),
  ];
}

function checkRequired(
  context: JsonContext,
  records: Record<string, unknown>[],
): Finding[] {
  const keys = new Set(records.flatMap((record) => Object.keys(record)));
  const absent = context.required.filter((name) => !keys.has(name));
  if (absent.length === 0) return [];
  return [
    finding(
      "error",
      "examples",
      "Required field missing from every record of the example",
      `In \`${context.path}\` (${context.label}) these required fields are missing: ${joinList(absent)}. Every example record carries all \`required: true\` fields.`,
    ),
  ];
}

function checkValues(
  context: JsonContext,
  records: Record<string, unknown>[],
): Finding[] {
  const wrongTypes: string[] = [];
  const outOfRange: string[] = [];

  for (const record of records) {
    for (const [name, rawField] of Object.entries(context.modelFields)) {
      if (!(name in record)) continue;
      const field = asObject(rawField);
      const value = record[name];
      if (value === null) continue;

      const guard = typeGuards[String(field.type ?? "")];
      if (guard && !guard(value)) {
        wrongTypes.push(`${name} (\`${field.type}\`, found ${JSON.stringify(value)})`);
        continue;
      }

      const minimum = numeric(field.minimum);
      const maximum = numeric(field.maximum);
      const actual = numeric(value);
      if (actual === undefined) continue;
      if (minimum !== undefined && actual < minimum) {
        outOfRange.push(`${name} (\`minimum: ${minimum}\`, found ${actual})`);
      }
      if (maximum !== undefined && actual > maximum) {
        outOfRange.push(`${name} (\`maximum: ${maximum}\`, found ${actual})`);
      }
    }
  }

  return [
    ...report(
      wrongTypes,
      "warning",
      "JSON example values whose type differs from the model",
      (list) =>
        `In \`${context.path}\` (${context.label}) these values break \`type\`: ${joinList(list)}.`,
    ),
    ...report(
      outOfRange,
      "warning",
      "JSON example values outside the model ranges",
      (list) =>
        `In \`${context.path}\` (${context.label}) these values break \`minimum\`/\`maximum\`: ${joinList(list)}.`,
    ),
  ];
}

function report(
  offenders: string[],
  severity: "error" | "warning",
  title: string,
  detail: (list: string[]) => string,
): Finding[] {
  return offenders.length === 0 ? [] : [finding(severity, "examples", title, detail(offenders))];
}

function readRecords(source: string): Record<string, unknown>[] {
  const trimmed = source.trim();
  if (!trimmed) return [];

  const whole = tryJson(trimmed);
  if (whole !== undefined) return toRecords(whole);

  return trimmed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const value = tryJson(line);
      return value === undefined ? [] : toRecords(value);
    });
}

function toRecords(document: unknown): Record<string, unknown>[] {
  const parsed = jsonExampleSchema.safeParse(document);
  if (!parsed.success) return [];
  return Array.isArray(parsed.data) ? parsed.data : [parsed.data];
}

function tryJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function numeric(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return undefined;
}

const typeGuards: Record<string, (value: unknown) => boolean> = {
  string: (value) => typeof value === "string",
  text: (value) => typeof value === "string",
  int: (value) => typeof value === "number" && Number.isInteger(value),
  integer: (value) => typeof value === "number" && Number.isInteger(value),
  long: (value) => typeof value === "number" && Number.isInteger(value),
  number: (value) => typeof value === "number",
  decimal: (value) => typeof value === "number",
  double: (value) => typeof value === "number",
  float: (value) => typeof value === "number",
  boolean: (value) => typeof value === "boolean",
  timestamp: (value) => typeof value === "string",
  timestamp_tz: (value) => typeof value === "string",
  date: (value) => typeof value === "string",
  time: (value) => typeof value === "string",
  object: (value) => typeof value === "object" && value !== null,
  array: (value) => Array.isArray(value),
  map: (value) => typeof value === "object" && value !== null && !Array.isArray(value),
};
