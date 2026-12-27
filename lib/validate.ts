const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns the list if it's an array of unique UUIDs, otherwise null. */
export function parseIdList(value: unknown, max = 500): string[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  if (!value.every((v) => typeof v === "string" && UUID_RE.test(v))) return null;
  return new Set(value).size === value.length ? (value as string[]) : null;
}
