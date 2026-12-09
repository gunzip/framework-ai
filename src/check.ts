import type { Contract } from "./contract.ts";
import type { Finding } from "./findings.ts";
import { checkAvroSchema } from "./checks/avro.ts";
import { checkWhitespace } from "./checks/document.ts";
import { checkExamples, checkServers } from "./checks/examples.ts";
import {
  checkFieldLabels,
  checkPartitioning,
  checkPii,
  checkQualityDataset,
  checkServiceLevels,
  checkTargetTables,
} from "./checks/model.ts";

export function checkContract(contract: Contract): Finding[] {
  const findings: Finding[] = [
    ...checkWhitespace(contract),
    ...checkServers(contract),
    ...checkAvroSchema(contract),
    ...checkExamples(contract),
    ...checkPartitioning(contract),
    ...checkTargetTables(contract),
    ...checkFieldLabels(contract),
    ...checkPii(contract),
    ...checkQualityDataset(contract),
    ...checkServiceLevels(contract),
  ];

  return findings.sort((left, right) => severityRank(left) - severityRank(right));
}

function severityRank(finding: Finding): number {
  return finding.severity === "error" ? 0 : 1;
}
