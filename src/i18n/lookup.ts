import type { Dict } from ".";
/** Resolves a dotted key such as "auth.invalid"; returns the key itself when missing. */
export function tk(t: Dict, key: string | undefined | null): string {
  if (!key) return "";
  let cur: unknown = t;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
    else return key;
  }
  return typeof cur === "string" ? cur : key;
}
