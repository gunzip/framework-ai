import type { Contract } from "../contract.ts";

export function isObject(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asObject(value: unknown): Record<string, any> {
  return isObject(value) ? value : {};
}

export function asArray(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

export function topLevelFields(model: unknown): Record<string, any> {
  return asObject(asObject(model).fields);
}

export function technicalFields(model: unknown): Record<string, any> {
  const merged: Record<string, any> = {};
  for (const table of asArray(asObject(model).target_tables)) {
    if (isObject(table) && isObject(table.technicalFields)) {
      Object.assign(merged, table.technicalFields);
    }
  }
  return merged;
}

export function contractModels(contract: Contract): Record<string, any> {
  return asObject(contract.models);
}

export function targetTableNames(contract: Contract): string[] {
  const names: string[] = [];
  for (const model of Object.values(contractModels(contract))) {
    for (const table of asArray(asObject(model).target_tables)) {
      const name = asObject(table).tableName;
      if (typeof name === "string" && name) names.push(name);
    }
  }
  return names;
}

export function exampleLabel(example: Record<string, any>, index: number): string {
  const description = example.description;
  return typeof description === "string" && description.trim()
    ? `"${description.trim()}"`
    : `#${index + 1}`;
}
