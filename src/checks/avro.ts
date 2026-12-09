import type { Contract } from "../contract.ts";
import { finding, type Finding, joinList } from "../findings.ts";
import {
  asArray,
  asObject,
  contractModels,
  isObject,
  topLevelFields,
} from "./helpers.ts";

interface AvroBlock {
  name: string;
  path: string;
  raw: unknown;
}

function avroBlocks(contract: Contract): AvroBlock[] {
  const models = asObject(asObject(contract.schema).specification).models;
  const blocks: AvroBlock[] = [];

  const push = (name: unknown, path: string, value: unknown) => {
    const resolvedName =
      typeof name === "string" && name
        ? name
        : typeof asObject(value).model === "string"
          ? String(asObject(value).model)
          : "";
    if (!resolvedName) return;
    const raw = isObject(value) && "schema" in value ? asObject(value).schema : value;
    blocks.push({ name: resolvedName, path, raw });
  };

  if (Array.isArray(models)) {
    models.forEach((entry, index) => {
      const path = `schema.specification.models[${index}]`;
      if (isObject(entry) && typeof entry.model === "string") {
        push(entry.model, path, entry);
        return;
      }
      for (const [name, value] of Object.entries(asObject(entry))) {
        push(name, path, value);
      }
    });
    return blocks;
  }

  for (const [name, value] of Object.entries(asObject(models))) {
    push(name, `schema.specification.models.${name}`, value);
  }
  return blocks;
}

export function checkAvroSchema(contract: Contract): Finding[] {
  const findings: Finding[] = [];
  const models = contractModels(contract);

  for (const block of avroBlocks(contract)) {
    if (!(block.name in models)) {
      findings.push(
        finding(
          "error",
          "schema",
          `Schema Avro per il model inesistente \`${block.name}\``,
          `Lo schema in \`${block.path}\` dichiara il model \`${block.name}\`, che non esiste in \`models\`. Aggiungi il model oppure rimuovi lo schema.`,
        ),
      );
      continue;
    }

    let avro: Record<string, any>;
    try {
      const parsed = typeof block.raw === "string" ? JSON.parse(block.raw) : block.raw;
      avro = asObject(parsed);
      if (!Array.isArray(avro.fields)) throw new Error('manca la chiave "fields"');
    } catch (error) {
      findings.push(
        finding(
          "error",
          "schema",
          "Schema Avro non è JSON valido",
          `Il contenuto di \`${block.path}\` deve essere una stringa JSON con lo schema Avro del record: ${(error as Error).message}.`,
        ),
      );
      continue;
    }

    const modelFields = topLevelFields(models[block.name]);
    const modelNames = Object.keys(modelFields);
    const avroFields = asArray(avro.fields).map(asObject);
    const avroNames = avroFields.map((field) => String(field.name ?? ""));

    const missing = modelNames.filter((name) => !avroNames.includes(name));
    if (missing.length > 0) {
      findings.push(
        finding(
          "error",
          "schema",
          "Campo del model assente nello schema Avro",
          `In \`${block.path}\` mancano i campi dichiarati in \`models.${block.name}.fields\`: ${joinList(missing)}.`,
        ),
      );
    }

    const extra = avroNames.filter((name) => !modelNames.includes(name));
    if (extra.length > 0) {
      findings.push(
        finding(
          "error",
          "schema",
          "Campo Avro non dichiarato nel model",
          `In \`${block.path}\` ci sono campi assenti da \`models.${block.name}.fields\`: ${joinList(extra)}.`,
        ),
      );
    }

    const nullableMismatch: string[] = [];
    for (const field of avroFields) {
      const name = String(field.name ?? "");
      const modelField = modelFields[name];
      if (!isObject(modelField)) continue;
      const required = modelField.required === true;
      const avroNullable = asArray(field.type).some(
        (entry) => entry === "null" || asObject(entry).type === "null",
      );
      if (required === avroNullable) nullableMismatch.push(name);
    }
    if (nullableMismatch.length > 0) {
      findings.push(
        finding(
          "error",
          "schema",
          "Nullabilità Avro diversa da `required`",
          `In \`${block.path}\` questi campi non rispettano \`required\`: ${joinList(nullableMismatch)}. Un campo obbligatorio non ammette \`null\`; un campo opzionale deve includere \`"null"\` nell'unione del tipo.`,
        ),
      );
    }

    const modelOrder = modelNames.filter((name) => avroNames.includes(name));
    const avroOrder = avroNames.filter((name) => modelNames.includes(name));
    if (modelOrder.join() !== avroOrder.join()) {
      findings.push(
        finding(
          "warning",
          "schema",
          "Ordine dei campi Avro diverso dal model",
          `In \`${block.path}\` l'ordine è ${avroOrder.join(", ")}; in \`models.${block.name}.fields\` è ${modelOrder.join(", ")}. Allinea i due elenchi: l'ordine Avro fa parte del contratto con i consumer.`,
        ),
      );
    }
  }

  return findings;
}
