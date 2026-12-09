// Narrowing helpers for reading a contract document section by section. Every
// accessor answers "what is here" without throwing, so a check reports a broken
// shape instead of crashing on it.
import type { Contract } from "../contract.ts";

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asObject(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function topLevelFields(model: unknown): Record<string, unknown> {
  return asObject(asObject(model).fields);
}

export function technicalFields(model: unknown): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const table of asArray(asObject(model).target_tables)) {
    if (isObject(table) && isObject(table.technicalFields)) {
      Object.assign(merged, table.technicalFields);
    }
  }
  return merged;
}

export function contractModels(contract: Contract): Record<string, unknown> {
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
