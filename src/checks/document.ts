import type { Contract } from "../contract.ts";
import { finding, type Finding, joinList } from "../findings.ts";

function walk(value: unknown, path: string, visit: (path: string, text: string) => void) {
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
      "Spazi o tab iniziali/finali in un valore",
      `Questi valori hanno spazi o tab ai bordi: ${joinList(offenders)}. Rimuovili: finiscono nei file esportati e nei confronti tra versioni del contratto.`,
    ),
  ];
}
