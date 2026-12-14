import { createHash, randomBytes } from "node:crypto";

export function contentHash(...parts: (string | null | undefined)[]) {
  return createHash("sha256").update(parts.map((p) => p ?? "").join("␞")).digest("hex");
}

export function randomToken(bytes = 24) {
  return randomBytes(bytes).toString("base64url");
}

export function toNumber(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Decimal-safe sum of numeric strings at 3 decimal places (TND uses millimes). */
export function sumMoney(values: (string | number | null | undefined)[]): number {
  const millimes = values.reduce<number>((acc, v) => acc + Math.round(toNumber(v) * 1000), 0);
  return millimes / 1000;
}

export function formatMoney(v: string | number | null | undefined, currency = "TND", locale = "fr") {
  const n = toNumber(v);
  return new Intl.NumberFormat(locale === "fr" ? "fr-TN" : "en-GB", {
    style: "currency", currency, maximumFractionDigits: 0, minimumFractionDigits: 0,
  }).format(n);
}

export function formatCompact(v: number, locale = "fr") {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(v);
}

export function formatDate(d: string | Date | null | undefined, locale = "fr", tz = "Africa/Tunis") {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? d + "T12:00:00Z" : d) : d;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(date);
}

export function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}
