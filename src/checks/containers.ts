// Tells a field that holds a value from one that holds other fields. A container
// carries no value of its own, which is why the `pii` rule skips it.
const CONTAINER_TYPES = new Set(["object", "record", "struct", "array", "map"]);
const CONTAINER_KEYS = ["fields", "items", "keys", "values"];

export function isContainer(field: Record<string, unknown>): boolean {
  return (
    CONTAINER_TYPES.has(String(field.type)) ||
    CONTAINER_KEYS.some((key) => key in field)
  );
}
