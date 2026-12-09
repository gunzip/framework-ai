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

function walkNested(field: unknown, visit: (name: string) => void): void {
  if (!isObject(field)) return;
  for (const [name, nested] of Object.entries(asObject(field.fields))) {
    visit(name);
    walkNested(nested, visit);
  }
  for (const key of ["items", "keys", "values"]) {
    const value = (field as Record<string, unknown>)[key];
    if (isObject(value)) walkNested(value, visit);
  }
}

function partitionFieldName(entry: unknown): string {
  if (isObject(entry)) return String(entry.field ?? entry.name ?? "");
  return typeof entry === "string" ? entry : "";
}

export function checkPartitioning(contract: Contract): Finding[] {
  const findings: Finding[] = [];

  for (const [modelName, model] of Object.entries(contractModels(contract))) {
    const columns = new Set([
      ...Object.keys(topLevelFields(model)),
      ...Object.keys(technicalFields(model)),
    ]);
    const declared = new Set(columns);
    for (const field of [
      ...Object.values(topLevelFields(model)),
      ...Object.values(technicalFields(model)),
    ]) {
      walkNested(field, (name) => declared.add(name));
    }

    const missing: string[] = [];
    const nonTopLevel: string[] = [];
    for (const table of asArray(asObject(model).target_tables)) {
      for (const name of asArray(asObject(table).partitionBy).map(partitionFieldName)) {
        if (!name || name === "undefined") continue;
        if (!declared.has(name)) missing.push(name);
        else if (!columns.has(name)) nonTopLevel.push(name);
      }
    }

    if (missing.length > 0) {
      findings.push(
        finding(
          "error",
          "partitioning",
          `Campi di partizionamento non dichiarati nel model \`${modelName}\``,
          `\`partitionBy\` usa ${joinList(missing)}, che non è un campo del model, un campo annidato né un technical field di \`${modelName}\`: la partizione non punta a nulla. Aggiungi il campo oppure correggi il riferimento.`,
        ),
      );
    }
    if (nonTopLevel.length > 0) {
      findings.push(
        finding(
          "warning",
          "partitioning",
          `Partizionamento su un campo non di primo livello in \`${modelName}\``,
          `\`partitionBy\` usa ${joinList(nonTopLevel)}, che è un campo annidato. È consentito, ma partizionare su una colonna di primo livello (o su un technicalField) è più chiaro per chi legge il contratto.`,
        ),
      );
    }
  }

  return findings;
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
      `\`models.${modelName}.target_tables\` dichiara ${tables.length} tabelle (${tables.join(", ")}). Tieni \`${first}\` e sposta ${joinList(others)} in un altro model: un model descrive una sola tabella fisica.`,
    );
  }
  if (messages.length === 0) return [];
  return [
    finding(
      "warning",
      "target_tables",
      "Più target_tables nello stesso model",
      messages.join(" "),
    ),
  ];
}

export function checkFieldLabels(contract: Contract): Finding[] {
  const fields: string[] = [];

  const walk = (keyName: string, field: unknown) => {
    if (!isObject(field)) return;
    const label = asObject(field).name;
    if (typeof label === "string") {
      const own = [asObject(field).title, asObject(field).description];
      if (own.some((value) => typeof value === "string" && value.trim() === label.trim())) {
        fields.push(keyName);
      }
    }
    for (const [name, nested] of Object.entries(asObject(asObject(field).fields))) {
      walk(name, nested);
    }
    for (const key of ["items", "keys", "values"]) {
      if (isObject((field as Record<string, unknown>)[key])) walk(keyName, (field as any)[key]);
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
      "Il `name` del campo ripete il suo `title`/`description`",
      `${joinList(unique)} impostano \`name\` con lo stesso testo di \`title\` o \`description\` del campo, invece di un identificativo distinto. Rimuovi \`name\` oppure usa un'etichetta che aggiunga informazione: la chiave del campo è già univoca.`,
    ),
  ];
}

export function checkQualityDataset(contract: Contract): Finding[] {
  const dataset = asObject(contract.quality).dataset;
  if (dataset === undefined || dataset === null) return [];
  const name = String(dataset).trim();
  if (!name) return [];

  const tables = Object.values(contractModels(contract)).flatMap((model) =>
    asArray(asObject(model).target_tables)
      .map((table) => asObject(table).tableName)
      .filter((value): value is string => typeof value === "string" && value !== ""),
  );
  if (tables.length === 0 || tables.includes(name)) return [];

  return [
    finding(
      "error",
      "quality",
      `Dataset dei quality check fuori dal contratto: \`${name}\``,
      `I quality check puntano al dataset \`${name}\`, che non è una delle tabelle fisiche del contratto (${joinList(tables)}). I controlli descritti nel file devono riferirsi alla tabella dichiarata in \`target_tables\`.`,
    ),
  ];
}

export function checkServiceLevels(contract: Contract): Finding[] {
  const declared = new Set<string>();
  for (const model of Object.values(contractModels(contract))) {
    for (const name of Object.keys(topLevelFields(model))) declared.add(name);
    for (const name of Object.keys(technicalFields(model))) declared.add(name);
  }

  const references: { value: string; path: string }[] = [];
  const updates = asObject(asObject(contract.servicelevels).updates);
  if (updates.lastUpdateField !== undefined) {
    references.push({
      value: String(updates.lastUpdateField),
      path: "servicelevels.updates.lastUpdateField",
    });
  }
  asArray(updates.fields).forEach((field, index) => {
    references.push({
      value: String(field),
      path: `servicelevels.updates.fields[${index}]`,
    });
  });

  const unknown = references.filter(({ value }) => !declared.has(value));
  if (unknown.length === 0) return [];
  return [
    finding(
      "error",
      "servicelevels",
      "servicelevels riferisce campi inesistenti",
      `${unknown.map(({ path, value }) => `\`${path}\` vale \`${value}\``).join("; ")}. I riferimenti di \`servicelevels\` devono puntare a un campo dichiarato nel model o nei technicalFields: un rinomina o una maiuscola diversa rompe il riferimento.`,
    ),
  ];
}

export function checkPii(contract: Contract): Finding[] {
  const missing: string[] = [];

  const CONTAINER_TYPES = new Set(["object", "record", "struct", "array", "map"]);

  const isContainer = (node: Record<string, unknown>) =>
    CONTAINER_TYPES.has(String(node.type)) ||
    ["fields", "items", "keys", "values"].some((key) => key in node);

  const walk = (path: string, field: unknown) => {
    if (!isObject(field)) return;
    const node = asObject(field);
    if (!("$ref" in node) && !isContainer(node) && !("pii" in node)) missing.push(path);
    for (const [name, nested] of Object.entries(asObject(node.fields))) {
      walk(`${path}.fields.${name}`, nested);
    }
    for (const key of ["items", "keys", "values"]) {
      const value = (node as Record<string, unknown>)[key];
      if (isObject(value)) walk(`${path}.${key}`, value);
    }
  };

  for (const [modelName, model] of Object.entries(contractModels(contract))) {
    for (const [name, field] of Object.entries(topLevelFields(model))) {
      walk(`${modelName}.${name}`, field);
    }
    for (const [name, field] of Object.entries(technicalFields(model))) {
      walk(`${modelName}.${name}`, field);
    }
  }

  if (missing.length === 0) return [];
  return [
    finding(
      "error",
      "fields",
      "Campi senza `pii`",
      `${missing.map((path) => `\`${path}\``).join(", ")} non dichiarano \`pii\`, obbligatorio su ogni campo foglia: è l'informazione che dice se il dato è personale, e senza di essa classificazione e accessi restano indovinati. Aggiungi \`pii: true\` o \`pii: false\`; un campo che eredita da una definition lo dichiara nella definition, mentre oggetti e array non lo dichiarano perché non trasportano un valore.`,
    ),
  ];
}
