// Checks on the shape of a model: partitions resolve to a field, one model maps
// one physical table, and a field label adds information. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding, joinList } from "../findings.ts";
import {
  asArray,
  asObject,
  contractModels,
  isObject,
  technicalFields,
  topLevelFields,
} from "./helpers.ts";

export function checkPartitioning(contract: Contract): Finding[] {
  const findings: Finding[] = [];

  for (const [modelName, model] of Object.entries(contractModels(contract))) {
    const columns = declaredColumns(model);
    const missing: string[] = [];
    const nonTopLevel: string[] = [];

    for (const table of asArray(asObject(model).target_tables)) {
      for (const name of asArray(asObject(table).partitionBy).map(partitionFieldName)) {
        if (!name || name === "undefined") continue;
        if (!columns.has(name)) missing.push(name);
        else if (!topLevelColumns(model).has(name)) nonTopLevel.push(name);
      }
    }

    if (missing.length > 0) {
      findings.push(
        finding(
          "error",
          "partitioning",
          `Partition fields the model \`${modelName}\` does not declare`,
          `\`partitionBy\` uses ${joinList(missing)}, which is not a field of the model, a nested field or a technical field of \`${modelName}\`: the partition points at nothing. Add the field or fix the reference.`,
        ),
      );
    }
    if (nonTopLevel.length > 0) {
      findings.push(
        finding(
          "warning",
          "partitioning",
          `Partitioning on a field that is not top level in \`${modelName}\``,
          `\`partitionBy\` uses ${joinList(nonTopLevel)}, which is a nested field. It is allowed, but partitioning on a top-level column (or a technical field) reads more clearly in the contract.`,
        ),
      );
    }
  }

  return findings;
}

// A partition may name a top-level column, a technical field or a field nested
// inside one of them; only the first two are preferred.
function declaredColumns(model: unknown): Set<string> {
  const names = new Set([...topLevelColumns(model), ...Object.keys(technicalFields(model))]);
  for (const field of [...Object.values(topLevelFields(model)), ...Object.values(technicalFields(model))]) {
    walkNested(field, (name) => names.add(name));
  }
  return names;
}

function topLevelColumns(model: unknown): Set<string> {
  return new Set([
    ...Object.keys(topLevelFields(model)),
    ...Object.keys(technicalFields(model)),
  ]);
}

function walkNested(field: unknown, visit: (name: string) => void): void {
  if (!isObject(field)) return;
  for (const [name, nested] of Object.entries(asObject(field.fields))) {
    visit(name);
    walkNested(nested, visit);
  }
  for (const key of ["items", "keys", "values"]) {
    const value = field[key];
    if (isObject(value)) walkNested(value, visit);
  }
}

function partitionFieldName(entry: unknown): string {
  if (isObject(entry)) return String(entry.field ?? entry.name ?? "");
  return typeof entry === "string" ? entry : "";
}

export function checkTargetTables(contract: Contract): Finding[] {
  const messages: string[] = [];
  for (const [modelName, model] of Object.entries(contractModels(contract))) {
    const tables = asArray(asObject(model).target_tables)
      .map((table) => String(asObject(table).tableName ?? ""))
      .filter(Boolean);
    if (tables.length <= 1) continue;
    const [first, ...others] = tables;
    messages.push(
      `\`models.${modelName}.target_tables\` declares ${tables.length} tables (${tables.join(", ")}). Keep \`${first}\` and move ${joinList(others)} to another model: one model describes one physical table.`,
    );
  }
  if (messages.length === 0) return [];
  return [
    finding(
      "warning",
      "target_tables",
      "More than one target_tables in the same model",
      messages.join(" "),
    ),
  ];
}

// The published schema fixes the shape of a target table:
// `^[a-zA-Z0-9_]+\.(gold|silver|bronze|diamond)_[a-zA-Z0-9_]+$`. A bare name
// passes every local check and fails validation before the linters run.
const TABLE_NAME = /^[a-zA-Z0-9_]+\.(gold|silver|bronze|diamond)_[a-zA-Z0-9_]+$/;

export function checkTableNames(contract: Contract): Finding[] {
  const offenders: string[] = [];
  for (const [modelName, model] of Object.entries(contractModels(contract))) {
    for (const table of asArray(asObject(model).target_tables)) {
      const name = String(asObject(table).tableName ?? "");
      if (name && !TABLE_NAME.test(name)) offenders.push(`\`${modelName}\` → \`${name}\``);
    }
  }
  if (offenders.length === 0) return [];

  return [
    finding(
      "error",
      "target_tables",
      "Table name outside `<db>.<layer>_<table>`",
      `${joinList(offenders)} ${offenders.length === 1 ? "is not" : "are not"} shaped \`<db>.<layer>_<table>\`, with \`layer\` among \`gold\`, \`silver\`, \`bronze\`, \`diamond\`. \`tableName\` must match \`^[a-zA-Z0-9_]+\\.(gold|silver|bronze|diamond)_[a-zA-Z0-9_]+$\` in the published schema, so a bare name fails the official lint. Write \`db_interop.silver_eservice\`, and keep the model key without the prefix.`,
    ),
  ];
}

export function checkFieldLabels(contract: Contract): Finding[] {
  const fields: string[] = [];

  const walk = (keyName: string, field: unknown) => {
    if (!isObject(field)) return;
    const label = field.name;
    if (typeof label === "string") {
      const own = [field.title, field.description];
      if (own.some((value) => typeof value === "string" && value.trim() === label.trim())) {
        fields.push(keyName);
      }
    }
    for (const [name, nested] of Object.entries(asObject(field.fields))) {
      walk(name, nested);
    }
    for (const key of ["items", "keys", "values"]) {
      if (isObject(field[key])) walk(keyName, field[key]);
    }
  };

  for (const model of Object.values(contractModels(contract))) {
    for (const [name, field] of Object.entries(topLevelFields(model))) walk(name, field);
  }

  const unique = [...new Set(fields)];
  if (unique.length === 0) return [];
  return [
    finding(
      "warning",
      "fields",
      "A field `name` repeats its own `title`/`description`",
      `${joinList(unique)} set \`name\` to the same text as the field's \`title\` or \`description\` instead of a distinct identifier. Drop \`name\` or use a label that adds information: the field key is already unique.`,
    ),
  ];
}
