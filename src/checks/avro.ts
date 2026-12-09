// Checks that the Avro schema inside `schema.specification` agrees with the
// model: same fields, same nullability, same order. Domain layer.
import { z } from "zod";

import type { Contract } from "../contract.ts";
import { errorMessage } from "../errors.ts";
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

// The Avro schema is external input: a record is all this module reads, and the
// field definitions stay untyped because only their name and type matter here.
const avroRecordSchema = z.looseObject({ fields: z.array(z.unknown()) });

type AvroRecord = z.infer<typeof avroRecordSchema>;

export function checkAvroSchema(contract: Contract): Finding[] {
  const models = contractModels(contract);
  return avroBlocks(contract).flatMap((block) => checkBlock(block, models));
}

function checkBlock(block: AvroBlock, models: Record<string, unknown>): Finding[] {
  if (!(block.name in models)) {
    return [
      finding(
        "error",
        "schema",
        `Avro schema for a model the contract does not declare: \`${block.name}\``,
        `The schema in \`${block.path}\` names the model \`${block.name}\`, absent from \`models\`. Add the model or remove the schema.`,
      ),
    ];
  }

  let avro: AvroRecord;
  try {
    avro = readAvro(block.raw);
  } catch (error) {
    return [
      finding(
        "error",
        "schema",
        "Avro schema is not valid JSON",
        `The content of \`${block.path}\` must be a JSON string holding the Avro record schema: ${errorMessage(error)}.`,
      ),
    ];
  }

  const modelFields = topLevelFields(models[block.name]);
  const modelNames = Object.keys(modelFields);
  const avroFields = asArray(avro.fields).map(asObject);
  const avroNames = avroFields.map((field) => String(field.name ?? ""));

  return [
    ...checkMissing(block, modelNames, avroNames),
    ...checkExtra(block, modelNames, avroNames),
    ...checkNullability(block, avroFields, modelFields),
    ...checkOrder(block, modelNames, avroNames),
  ];
}

function checkMissing(
  block: AvroBlock,
  modelNames: string[],
  avroNames: string[],
): Finding[] {
  const missing = modelNames.filter((name) => !avroNames.includes(name));
  if (missing.length === 0) return [];
  return [
    finding(
      "error",
      "schema",
      "Model field missing from the Avro schema",
      `In \`${block.path}\` these fields declared in \`models.${block.name}.fields\` are missing: ${joinList(missing)}.`,
    ),
  ];
}

function checkExtra(
  block: AvroBlock,
  modelNames: string[],
  avroNames: string[],
): Finding[] {
  const extra = avroNames.filter((name) => !modelNames.includes(name));
  if (extra.length === 0) return [];
  return [
    finding(
      "error",
      "schema",
      "Avro field the model does not declare",
      `In \`${block.path}\` these fields are absent from \`models.${block.name}.fields\`: ${joinList(extra)}.`,
    ),
  ];
}

function checkNullability(
  block: AvroBlock,
  avroFields: Record<string, unknown>[],
  modelFields: Record<string, unknown>,
): Finding[] {
  const mismatched: string[] = [];
  for (const avroField of avroFields) {
    const name = String(avroField.name ?? "");
    const modelField = modelFields[name];
    if (!isObject(modelField)) continue;
    const required = modelField.required === true;
    const avroNullable = asArray(avroField.type).some(
      (entry) => entry === "null" || asObject(entry).type === "null",
    );
    if (required === avroNullable) mismatched.push(name);
  }

  if (mismatched.length === 0) return [];
  return [
    finding(
      "error",
      "schema",
      "Avro nullability differs from `required`",
      `In \`${block.path}\` these fields break \`required\`: ${joinList(mismatched)}. A required field rejects \`null\`; an optional field carries \`"null"\` in its type union.`,
    ),
  ];
}

function checkOrder(
  block: AvroBlock,
  modelNames: string[],
  avroNames: string[],
): Finding[] {
  const modelOrder = modelNames.filter((name) => avroNames.includes(name));
  const avroOrder = avroNames.filter((name) => modelNames.includes(name));
  if (modelOrder.join() === avroOrder.join()) return [];
  return [
    finding(
      "warning",
      "schema",
      "Avro field order differs from the model",
      `In \`${block.path}\` the order is ${avroOrder.join(", ")}; in \`models.${block.name}.fields\` it is ${modelOrder.join(", ")}. Align the two lists: the Avro order is part of what consumers read.`,
    ),
  ];
}

function readAvro(raw: unknown): AvroRecord {
  let document: unknown;
  try {
    document = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (error) {
    throw new Error(`not valid JSON: ${errorMessage(error)}`, { cause: error });
  }

  const parsed = avroRecordSchema.safeParse(document);
  if (!parsed.success) {
    throw new Error('missing a "fields" array', { cause: parsed.error });
  }
  return parsed.data;
}

function avroBlocks(contract: Contract): AvroBlock[] {
  const models = asObject(asObject(contract.schema).specification).models;
  const blocks: AvroBlock[] = [];

  const push = (name: unknown, path: string, value: unknown) => {
    const resolved =
      typeof name === "string" && name
        ? name
        : typeof asObject(value).model === "string"
          ? String(asObject(value).model)
          : "";
    if (!resolved) return;
    const raw = isObject(value) && "schema" in value ? asObject(value).schema : value;
    blocks.push({ name: resolved, path, raw });
  };

  // Two shapes are accepted by the specification: a map of name to schema, or a
  // list of entries that carry the model name beside the schema.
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
