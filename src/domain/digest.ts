import type { DigestContent } from "@/db/schema";

export const digestIsEmpty = (c: DigestContent) => c.sent.length === 0 && c.escalated.length === 0 && c.waiting.length === 0;

/** Plain-text email that tells the team what the autopilot did on one day and what waits for them. */
export function digestEmail(c: DigestContent, orgName: string, day: string, locale: "fr" | "en", appUrl: string) {
  const fr = locale === "fr";
  const base = appUrl.replace(/\/$/, "");
  const link = (eventId: string, prospectId: string) => `${base}/events/${eventId}/sponsors/${prospectId}/conversation`;
  const out: string[] = [];
  out.push(fr ? `Autopilote, journée du ${day} (${orgName})` : `Autopilot, ${day} (${orgName})`, "");
  out.push(fr ? `Messages envoyés par l'IA : ${c.sent.length}` : `Messages sent by the AI: ${c.sent.length}`);
  for (const m of c.sent) out.push(`- ${m.company}${m.subject ? ` : ${m.subject}` : ""}\n  ${link(m.eventId, m.prospectId)}`);
  out.push("", fr ? `Rendus à l'équipe : ${c.escalated.length}` : `Handed back to the team: ${c.escalated.length}`);
  for (const m of c.escalated) out.push(`- ${m.company} : ${m.reason}\n  ${link(m.eventId, m.prospectId)}`);
  out.push("", fr ? `En attente de votre validation : ${c.waiting.length}` : `Waiting for your approval: ${c.waiting.length}`);
  for (const m of c.waiting) out.push(`- ${m.company}\n  ${link(m.eventId, m.prospectId)}`);
  out.push("", fr ? "L'autopilote ne signe jamais. La signature et les paiements restent confirmés par un membre." : "The autopilot never signs. Signature and payments stay with a member.");
  out.push(fr ? `Désactiver ce récapitulatif : ${base}/settings` : `Turn off this digest: ${base}/settings`);
  const subject = fr
    ? `Autopilote ${day} : ${c.sent.length} envoyé(s), ${c.escalated.length + c.waiting.length} à traiter`
    : `Autopilot ${day}: ${c.sent.length} sent, ${c.escalated.length + c.waiting.length} to handle`;
  return { subject, body: out.join("\n") };
}

/** Calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function dayIn(tz: string, at: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}
export function hourIn(tz: string, at: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(at));
}
export function previousDay(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
