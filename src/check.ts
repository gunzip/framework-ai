// Runs every structural check on one contract and returns the findings ordered
// by severity. Domain layer: callers pass a parsed `Contract`, so this module
// performs no I/O and needs no configuration.
import { checkAvroSchema } from "./checks/avro.ts";
import { checkWhitespace } from "./checks/document.ts";
import { checkExamples } from "./checks/examples.ts";
import { checkPii } from "./checks/fields.ts";
import {
  checkFieldLabels,
  checkPartitioning,
  checkTableNames,
  checkTargetTables,
} from "./checks/model.ts";
import {
  checkQualityChecksFor,
  checkQualityDataset,
  checkQualitySpecification,
  checkServiceLevels,
} from "./checks/references.ts";
import { checkServers } from "./checks/servers.ts";
import type { Contract } from "./contract.ts";
import type { Finding } from "./findings.ts";

export function checkContract(contract: Contract): Finding[] {
  const findings: Finding[] = [
    ...checkWhitespace(contract),
    ...checkServers(contract),
    ...checkAvroSchema(contract),
    ...checkExamples(contract),
    ...checkPartitioning(contract),
    ...checkTargetTables(contract),
    ...checkTableNames(contract),
    ...checkFieldLabels(contract),
    ...checkPii(contract),
    ...checkQualityDataset(contract),
    ...checkQualitySpecification(contract),
    ...checkQualityChecksFor(contract),
    ...checkServiceLevels(contract),
  ];

  return findings.sort((left, right) => severityRank(left) - severityRank(right));
}

function severityRank(finding: Finding): number {
  return finding.severity === "error" ? 0 : 1;
}
