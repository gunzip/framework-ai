// Checks on the references a contract makes outside its own section: the dataset
// of the quality checks and the fields named by `servicelevels` must exist in the
// contract. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding, joinList } from "../findings.ts";
import { asArray, asObject, contractModels, technicalFields, topLevelFields } from "./helpers.ts";

export function checkQualityDataset(contract: Contract): Finding[] {
  const dataset = asObject(contract.quality).dataset;
  if (dataset === undefined || dataset === null) return [];
  const name = String(dataset).trim();
  if (!name) return [];

  const tables = physicalTables(contract);
  if (tables.length === 0 || tables.includes(name)) return [];

  return [
    finding(
      "error",
      "quality",
      `Quality check dataset outside the contract: \`${name}\``,
      `The quality checks point at the dataset \`${name}\`, which is not one of the physical tables of the contract (${joinList(tables)}). The checks described in the file refer to the table declared in \`target_tables\`.`,
    ),
  ];
}

export function checkServiceLevels(contract: Contract): Finding[] {
  const declared = new Set<string>();
  for (const model of Object.values(contractModels(contract))) {
    for (const name of Object.keys(topLevelFields(model))) declared.add(name);
    for (const name of Object.keys(technicalFields(model))) declared.add(name);
  }

  const references = serviceLevelReferences(contract);
  const unknown = references.filter(({ value }) => !declared.has(value));
  if (unknown.length === 0) return [];

  return [
    finding(
      "error",
      "servicelevels",
      "servicelevels references fields that do not exist",
      `${unknown.map(({ path, value }) => `\`${path}\` is \`${value}\``).join("; ")}. References in \`servicelevels\` must point to a field declared in the model or in the technical fields: a rename or a different casing breaks the reference.`,
    ),
  ];
}

interface ServiceLevelReference {
  value: string;
  path: string;
}

function serviceLevelReferences(contract: Contract): ServiceLevelReference[] {
  const updates = asObject(asObject(contract.servicelevels).updates);
  const references: ServiceLevelReference[] = [];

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

  return references;
}

// The official lint resolves the table of a SodaCL block against the *model*
// names of the contract (`unknown model '<name>'`), while `dataset` names the
// physical table. A header carrying the physical table, database prefix
// included, passes nothing but the local check.
export function checkQualitySpecification(contract: Contract): Finding[] {
  const quality = asObject(contract.quality);
  const specification = quality.specification;
  if (specification === undefined || typeof specification === "string") return [];

  return [
    finding(
      "error",
      "quality",
      "Quality specification is not a string",
      "`quality.specification` is not a string: the published `datacontract.schema.json` declares it `oneOf: [string]`, so a YAML map of checks fails validation with `data.quality.specification must be valid exactly by one definition`, before any check runs. Write the SodaCL as a block scalar:\n\n  specification: |-\n    checks for <model>:\n      - row_count > 0",
    ),
  ];
}

export function checkQualityChecksFor(contract: Contract): Finding[] {
  const names = checksForNames(asObject(contract.quality).specification);
  const models = Object.keys(contractModels(contract));
  if (names.length === 0 || models.length === 0) return [];

  const unknown = names.filter((name) => !models.includes(name));
  if (unknown.length === 0) return [];

  return [
    finding(
      "error",
      "quality",
      "Quality check header naming no model",
      `The specification runs \`checks for ${joinList(unknown)}\`, which ${unknown.length === 1 ? "is not a model" : "are not models"} of the contract (${joinList(models)}). The official lint resolves that name against \`models\`, so it must be the model the checks run on, not the physical table: \`dataset\` keeps naming the table.`,
    ),
  ];
}

// The SodaCL text arrives either as a block string or already parsed as a map,
// whose keys are the `checks for ...` lines.
function checksForNames(specification: unknown): string[] {
  const text =
    typeof specification === "string"
      ? specification
      : Array.isArray(specification)
        ? specification.map((item) => String(item)).join("\n")
        : Object.keys(asObject(specification)).join("\n");

  return [...text.matchAll(/^[ \t]*checks for[ \t]+([^\s:[]+)/gm)].map((match) => match[1]!);
}

function physicalTables(contract: Contract): string[] {
  return Object.values(contractModels(contract)).flatMap((model) =>
    asArray(asObject(model).target_tables)
      .map((table) => asObject(table).tableName)
      .filter((value): value is string => typeof value === "string" && value !== ""),
  );
}
