// A finding is one statement about a contract: how severe it is, which section
// it concerns and the text shown to the author. Domain layer, free of I/O, so
// every check and every report format shares one vocabulary.
export type Severity = "error" | "warning";

export type Area =
  | "document"
  | "servers"
  | "fields"
  | "partitioning"
  | "target_tables"
  | "schema"
  | "examples"
  | "servicelevels"
  | "quality";

export interface Finding {
  severity: Severity;
  area: Area;
  title: string;
  detail: string;
}

export function finding(
  severity: Severity,
  area: Area,
  title: string,
  detail: string,
): Finding {
  return { severity, area, title, detail };
}

// Long lists are truncated: a finding that names 40 fields is unreadable, and
// the first ten are enough to locate the problem.
export function joinList(names: readonly string[], limit = 10): string {
  const shown = names.slice(0, limit);
  const extra = names.length - shown.length;
  return extra > 0 ? `${shown.join(", ")} (+${extra} more)` : shown.join(", ");
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
