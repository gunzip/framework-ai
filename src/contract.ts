// Turns a contract file into a typed document. Adapter layer: the only place
// where untrusted file content becomes a `Contract`. Every check reads the
// result and never parses YAML itself.
import { parse } from "yaml";
import { z } from "zod";

import { errorMessage } from "./errors.ts";

// Sections are open-ended: the specification adds keys between versions, so the
// schema pins the shape (a map at the root) and leaves section values untyped.
// Each check narrows what it reads.
export const contractSchema = z.record(z.string(), z.unknown());

export type Contract = z.infer<typeof contractSchema>;

export class ContractParseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ContractParseError";
  }
}

export function parseContract(source: string): Contract {
  const parsed = contractSchema.safeParse(readYaml(source));
  if (!parsed.success) {
    throw new ContractParseError(
      "the file does not contain a YAML map at its root",
      { cause: parsed.error },
    );
  }
  return parsed.data;
}

function readYaml(source: string): unknown {
  try {
    // Duplicate keys are rejected: silently keeping the last one hides a
    // mistake that the exported files would carry forward.
    return parse(source, { uniqueKeys: true });
  } catch (error) {
    throw new ContractParseError(`not valid YAML: ${errorMessage(error)}`, {
      cause: error,
    });
  }
}
