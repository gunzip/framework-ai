// Error helpers for the modules that turn external failures into a message:
// they keep the field human-readable while preserving the original error as
// `cause`, so a stack trace is still available with `--trace-warnings`.
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
