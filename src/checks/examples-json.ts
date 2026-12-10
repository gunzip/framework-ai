// Checks on a JSON example: one JSON object, the shape the official lint reads.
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
  const parsed = readExample(context.source);
  if (parsed.records.length === 0) {
    return [
      finding(
        "error",
        "examples",
        "JSON example is not readable",
        `\`${context.path}\` (${context.label}) holds no JSON object: write one object, \`{"field": "value", ...}\`, spanning as many lines as it needs.`,
      ),
    ];
  }

  return [
    ...checkShape(context, parsed.shape),
    ...checkKeys(context, parsed.records),
    ...checkRequired(context, parsed.records),
    ...checkValues(context, parsed.records),
  ];
}

// The official lint parses `data` with `json.loads` and reads `.keys()` from the
// result, so a list fails with `'list' object has no attribute 'keys'` and two
// objects one per line with `Extra data: line 2 column 1`. Accepting them here
// would leave the author with a contract the check passes and the lint rejects.
function checkShape(context: JsonContext, shape: ExampleShape): Finding[] {
  if (shape === "object") return [];
  const held = shape === "array" ? "a JSON array" : "more than one JSON object";
  return [
    finding(
      "error",
      "examples",
      "JSON example is not a single JSON document",
      `\`${context.path}\` (${context.label}) holds ${held}: the official lint reads one object and rejects anything else. Keep one object here and show the other records in a \`csv\` example.`,
    ),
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

// A single JSON object is the only shape the official lint accepts; the other
// two are parsed anyway, so the author gets the key and type findings too.
type ExampleShape = "object" | "array" | "lines";

interface ParsedExample {
  records: Record<string, unknown>[];
  shape: ExampleShape;
}

function readExample(source: string): ParsedExample {
  const trimmed = source.trim();
  if (!trimmed) return { records: [], shape: "object" };

  const whole = tryJson(trimmed);
  if (whole !== undefined) {
    const records = toRecords(whole);
    return { records, shape: Array.isArray(whole) ? "array" : "object" };
  }

  const lines = trimmed
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const value = tryJson(line);
      return value === undefined ? [] : toRecords(value);
    });
  return { records: lines, shape: "lines" };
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
