// Checks on the `servers` section: a JSON server without a delimiter leaves the
// payload format ambiguous. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding } from "../findings.ts";
import { asObject } from "./helpers.ts";

export function checkServers(contract: Contract): Finding[] {
  const findings: Finding[] = [];
  for (const [name, server] of Object.entries(asObject(contract.servers))) {
    const value = asObject(server);
    if (value.format !== "json" || value.delimiter) continue;
    findings.push(
      finding(
        "warning",
        "servers",
        "Server with `format: json` and no `delimiter`",
        `\`servers.${name}\` declares \`format: json\` but no \`delimiter\`. Without it a consumer cannot tell a JSON array from NDJSON records: add \`delimiter: new_line\` for NDJSON.`,
      ),
    );
  }
  return findings;
}
