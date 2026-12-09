// Checks that concern the document as a whole rather than one section: today the
// whitespace that leaks into exported files. Domain layer.
import type { Contract } from "../contract.ts";
import { finding, type Finding, joinList } from "../findings.ts";

export function checkWhitespace(contract: Contract): Finding[] {
  const offenders: string[] = [];

  walk(contract, "", (path, text) => {
    if (!text || text.includes("\n")) return;
    if (text !== text.trim() && text.trim() !== "") offenders.push(`\`${path}\``);
    else if (/\t/.test(text)) offenders.push(`\`${path}\` (tab)`);
  });

  if (offenders.length === 0) return [];
  return [
    finding(
      "warning",
      "document",
      "Leading or trailing spaces in a value",
      `These values carry spaces or tabs at their edges: ${joinList(offenders)}. Remove them: they reach the exported files and every comparison between contract versions.`,
    ),
  ];
}

function walk(
  value: unknown,
  path: string,
  visit: (path: string, text: string) => void,
): void {
  if (typeof value === "string") {
    visit(path, value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => walk(entry, `${path}[${index}]`, visit));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      walk(entry, path ? `${path}.${key}` : key, visit);
    }
  }
}
