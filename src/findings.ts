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

export function joinList(names: readonly string[], limit = 10): string {
  const shown = names.slice(0, limit);
  const extra = names.length - shown.length;
  return extra > 0 ? `${shown.join(", ")} (+altri ${extra})` : shown.join(", ");
}
