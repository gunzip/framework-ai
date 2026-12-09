// Checks on the `examples` section: an example must point at a declared model
// and then match it. This module resolves the reference and hands the payload to
// the CSV or JSON reader. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding } from "../findings.ts";
import { checkCsvExample } from "./examples-csv.ts";
import { checkJsonExample } from "./examples-json.ts";
import { asArray, asObject, contractModels, topLevelFields } from "./helpers.ts";

export function checkExamples(contract: Contract): Finding[] {
  const models = contractModels(contract);
  return asArray(contract.examples).flatMap((example, index) =>
    checkExample(asObject(example), index, models),
  );
}

function checkExample(
  entry: Record<string, unknown>,
  index: number,
  models: Record<string, unknown>,
): Finding[] {
  const path = `examples[${index}]`;
  const label = labelOf(entry, index);

  if (entry.model === undefined || entry.model === null) {
    return [
      finding(
        "error",
        "examples",
        "Example without a model",
        `\`${path}\` (${label}) declares no \`model\`: name the model the example refers to.`,
      ),
    ];
  }

  const modelName = String(entry.model);
  if (!(modelName in models)) {
    return [
      finding(
        "error",
        "examples",
        "Example points to a model the contract does not declare",
        `\`${path}.model\` (${label}) is \`${modelName}\`, absent from \`models\`. Fix the reference or add the model.`,
      ),
    ];
  }

  const modelFields = topLevelFields(models[modelName]);
  const declared = Object.keys(modelFields);
  const required = declared.filter(
    (name) => asObject(modelFields[name]).required === true,
  );
  const source = sourceOf(entry);

  if (entry.type === "csv") {
    return checkCsvExample({ source, path, label, declared, required });
  }
  if (entry.type === "json") {
    return checkJsonExample({ source, path, label, modelFields, declared, required });
  }
  return [];
}

function labelOf(entry: Record<string, unknown>, index: number): string {
  const description = entry.description;
  return typeof description === "string" && description.trim()
    ? description.trim()
    : `#${index + 1}`;
}

// The specification allows the payload under `data`, `examples` or `value`, as a
// string or as a list of strings.
function sourceOf(entry: Record<string, unknown>): string {
  const raw = entry.data ?? entry.examples ?? entry.value;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.map((item) => String(item)).join("\n");
  return "";
}
