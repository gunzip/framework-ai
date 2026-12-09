// Checks on the fields of a model that are not about structure: today the
// personal-data classification every leaf must declare. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding } from "../findings.ts";
import { asObject, contractModels, isObject, technicalFields, topLevelFields } from "./helpers.ts";
import { isContainer } from "./containers.ts";

export function checkPii(contract: Contract): Finding[] {
  const missing: string[] = [];

  const walk = (path: string, field: unknown) => {
    if (!isObject(field)) return;
    if (!("$ref" in field) && !isContainer(field) && !("pii" in field)) missing.push(path);
    for (const [name, nested] of Object.entries(asObject(field.fields))) {
      walk(`${path}.fields.${name}`, nested);
    }
    for (const key of ["items", "keys", "values"]) {
      if (isObject(field[key])) walk(`${path}.${key}`, field[key]);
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
      "Fields without `pii`",
      `${missing.map((path) => `\`${path}\``).join(", ")} declare no \`pii\`, which is required on every leaf field: it records whether the data is personal, and without it classification and access decisions are guessed. Add \`pii: true\` or \`pii: false\`; a field inheriting from a definition declares it in the definition, while objects and arrays declare nothing because they carry no value of their own.`,
    ),
  ];
}
