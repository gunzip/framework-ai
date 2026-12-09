import { parse } from "yaml";

export type Contract = Record<string, any>;

export class ContractParseError extends Error {}

export function parseContract(source: string): Contract {
  let document: unknown;
  try {
    document = parse(source, { uniqueKeys: true });
  } catch (error) {
    throw new ContractParseError(
      `Il file non è YAML valido: ${(error as Error).message}`,
    );
  }
  if (document === null || typeof document !== "object" || Array.isArray(document)) {
    throw new ContractParseError(
      "Il file non contiene un documento YAML con una mappa alla radice.",
    );
  }
  return document as Contract;
}
