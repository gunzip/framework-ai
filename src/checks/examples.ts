import type { Contract } from "../contract.ts";
import { parseCsv } from "../csv.ts";
import { finding, type Finding, joinList } from "../findings.ts";
import {
  asArray,
  asObject,
  contractModels,
  isObject,
  topLevelFields,
} from "./helpers.ts";

export function checkServers(contract: Contract): Finding[] {
  const findings: Finding[] = [];
  for (const [name, server] of Object.entries(asObject(contract.servers))) {
    const value = asObject(server);
    if (value.format !== "json" || value.delimiter) continue;
    findings.push(
      finding(
        "warning",
        "servers",
        "Server con `format: json` senza `delimiter`",
        `\`servers.${name}\` dichiara \`format: json\` ma non specifica \`delimiter\`. Senza delimiter un consumer non sa se il file contiene un array JSON o record NDJSON: aggiungi \`delimiter: new_line\` per NDJSON.`,
      ),
    );
  }
  return findings;
}

function exampleSource(example: Record<string, any>): string {
  const raw = example.data ?? example.examples ?? example.value;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.map((entry) => String(entry)).join("\n");
  return "";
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

export function checkExamples(contract: Contract): Finding[] {
  const findings: Finding[] = [];
  const models = contractModels(contract);

  asArray(contract.examples).forEach((example, index) => {
    const entry = asObject(example);
    const label = String(entry.description ?? `#${index + 1}`);
    const path = `examples[${index}]`;
    const source = exampleSource(entry);

    if (entry.model === undefined || entry.model === null) {
      findings.push(
        finding(
          "error",
          "examples",
          "Esempio senza model",
          `\`${path}\` (${label}) non dichiara \`model\`: aggiungi il nome del model a cui l'esempio si riferisce.`,
        ),
      );
      return;
    }

    const modelName = String(entry.model);
    if (!(modelName in models)) {
      findings.push(
        finding(
          "error",
          "examples",
          "Esempio riferito a un model inesistente",
          `\`${path}.model\` (${label}) vale \`${modelName}\`, assente in \`models\`. Correggi il riferimento o aggiungi il model.`,
        ),
      );
      return;
    }

    const modelFields = topLevelFields(models[modelName]);
    const declared = Object.keys(modelFields);
    const required = declared.filter((name) => asObject(modelFields[name]).required === true);

    if (entry.type === "csv") {
      findings.push(...checkCsv({ source, path, label, declared, required }));
      return;
    }

    if (entry.type === "json") {
      findings.push(...checkJson({ source, path, label, modelFields, required, declared }));
    }
  });

  return findings;
}

interface CsvContext {
  source: string;
  path: string;
  label: string;
  declared: string[];
  required: string[];
}

function checkCsv(context: CsvContext): Finding[] {
  const findings: Finding[] = [];
  const rows = parseCsv(context.source);
  if (rows.length === 0) {
    return [
      finding(
        "error",
        "examples",
        "Esempio CSV vuoto",
        `\`${context.path}\` (${context.label}) non contiene righe: aggiungi almeno l'header e un record di esempio.`,
      ),
    ];
  }

  const header = rows[0]!;
  const unknown = header.filter((name) => !context.declared.includes(name));
  const missingRequired = context.required.filter((name) => !header.includes(name));
  if (unknown.length > 0 || missingRequired.length > 0) {
    const details: string[] = [];
    if (unknown.length > 0) {
      details.push(`colonne non dichiarate nel model: ${joinList(unknown)}`);
    }
    if (missingRequired.length > 0) {
      details.push(`colonne obbligatorie mancanti: ${joinList(missingRequired)}`);
    }
    findings.push(
      finding(
        "error",
        "examples",
        "Header CSV diverso dai campi del model",
        `In \`${context.path}\` (${context.label}) l'header è \`${header.join(",")}\`: ${details.join("; ")}.`,
      ),
    );
  }

  const wrongWidth = rows
    .map((row, index) => ({ index, width: row.length }))
    .filter(({ index, width }) => index > 0 && width !== header.length);
  if (wrongWidth.length > 0) {
    findings.push(
      finding(
        "error",
        "examples",
        "Numero di colonne delle righe CSV diverso dall'header",
        `In \`${context.path}\` (${context.label}) l'header ha ${header.length} colonne, ma ${joinList(
          wrongWidth.map(({ index, width }) => `riga ${index + 1} (${width})`),
        )}. Controlla le virgole non quotate.`,
      ),
    );
  }

  return findings;
}

interface JsonContext {
  source: string;
  path: string;
  label: string;
  modelFields: Record<string, any>;
  required: string[];
  declared: string[];
}

function jsonRecords(source: string): Record<string, any>[] {
  const trimmed = source.trim();
  if (!trimmed) return [];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed.map(asObject);
    if (isObject(parsed)) return [parsed];
    return [];
  } catch {
    return trimmed
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return asObject(JSON.parse(line));
        } catch {
          return {};
        }
      });
  }
}

function checkJson(context: JsonContext): Finding[] {
  const findings: Finding[] = [];
  const records = jsonRecords(context.source);
  if (records.length === 0) {
    return [
      finding(
        "error",
        "examples",
        "Esempio JSON non leggibile",
        `\`${context.path}\` (${context.label}) non contiene record JSON validi: usa un array JSON oppure un record per riga (NDJSON).`,
      ),
    ];
  }

  const keys = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(record)) keys.add(key);
  }

  const unknown = [...keys].filter((key) => !context.declared.includes(key));
  if (unknown.length > 0) {
    findings.push(
      finding(
        "error",
        "examples",
        "Chiavi dell'esempio JSON non dichiarate nel model",
        `In \`${context.path}\` (${context.label}) compaiono le chiavi ${joinList(unknown)}, assenti dal model. Rimuovile dall'esempio o dichiarale nel model.`,
      ),
    );
  }

  const absentRequired = context.required.filter((name) => !keys.has(name));
  if (absentRequired.length > 0) {
    findings.push(
      finding(
        "error",
        "examples",
        "Campo obbligatorio assente da ogni record dell'esempio",
        `In \`${context.path}\` (${context.label}) mancano i campi obbligatori ${joinList(absentRequired)}. Ogni record di esempio deve contenere tutti i campi \`required: true\`.`,
      ),
    );
  }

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
        wrongTypes.push(`${name} (\`${field.type}\`, trovato ${JSON.stringify(value)})`);
        continue;
      }
      const minimum = numeric(field.minimum);
      const maximum = numeric(field.maximum);
      const actual = numeric(value);
      if (actual === undefined) continue;
      if (minimum !== undefined && actual < minimum) {
        outOfRange.push(`${name} (\`minimum: ${minimum}\`, trovato ${actual})`);
      }
      if (maximum !== undefined && actual > maximum) {
        outOfRange.push(`${name} (\`maximum: ${maximum}\`, trovato ${actual})`);
      }
    }
  }

  if (wrongTypes.length > 0) {
    findings.push(
      finding(
        "warning",
        "examples",
        "Valori dell'esempio JSON di tipo diverso dal model",
        `In \`${context.path}\` (${context.label}) questi valori non rispettano \`type\`: ${joinList(wrongTypes)}.`,
      ),
    );
  }

  if (outOfRange.length > 0) {
    findings.push(
      finding(
        "warning",
        "examples",
        "Valori dell'esempio JSON fuori dagli intervalli del model",
        `In \`${context.path}\` (${context.label}) questi valori violano \`minimum\`/\`maximum\`: ${joinList(outOfRange)}.`,
      ),
    );
  }

  return findings;
}
