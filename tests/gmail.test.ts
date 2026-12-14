import { describe, it, expect, beforeAll } from "vitest";
import { buildMime, parseIncoming, stripQuoted, isCandidateReply, emailOf, type GmailMessage } from "@/email/mime";
import { unsubscribeToken, readUnsubscribeToken } from "@/lib/unsubscribe";
import { digestEmail, digestIsEmpty, dayIn, hourIn, previousDay } from "@/domain/digest";

beforeAll(() => { process.env.SESSION_SECRET ??= "test-secret-test-secret-test-secret-42"; });
const enc = (s: string) => Buffer.from(s, "utf8").toString("base64url");

describe("outgoing MIME", () => {
  it("encodes UTF-8 subject and body, threads replies, adds List-Unsubscribe", () => {
    const raw = buildMime({ from: "club@gmail.com", fromName: "Club Énergie via SponsAi", to: "a@b.tn", subject: "Partenariat été", body: "Bonjour,\nÀ bientôt", inReplyTo: "<x@mail>", unsubscribeUrl: "https://app/u/t" });
    expect(raw).toMatch(/^From: =\?UTF-8\?B\?.+\?= <club@gmail\.com>\r\n/);
    expect(raw).toContain("Subject: =?UTF-8?B?");
    expect(raw).toContain("In-Reply-To: <x@mail>\r\nReferences: <x@mail>");
    expect(raw).toContain("List-Unsubscribe: <https://app/u/t>");
    const body = raw.split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Bonjour,\r\nÀ bientôt");
  });
  it("strips header injection", () => {
    const raw = buildMime({ from: "a@b.c", fromName: null, to: "x@y.z\r\nBcc: evil@x.com", subject: "hi\r\nBcc: evil@x.com", body: "." });
    expect(raw).not.toMatch(/\r\nBcc:/);
  });
});

describe("incoming Gmail messages", () => {
  const msg: GmailMessage = {
    id: "m1", threadId: "t1", labelIds: ["INBOX", "UNREAD"], internalDate: "1765000000000",
    payload: { mimeType: "multipart/alternative", headers: [{ name: "From", value: "Sana <Sana@Sponsor.TN>" }, { name: "Subject", value: "Re: Partenariat" }, { name: "Message-ID", value: "<abc@mail>" }],
      parts: [{ mimeType: "text/plain", body: { data: enc("Bonjour, nous sommes intéressés.\n\nLe lun. 8 déc. 2026 à 10:00, Club <club@gmail.com> a écrit :\n> Bonjour,\n> ancien message") } }, { mimeType: "text/html", body: { data: enc("<p>ignored</p>") } }] },
  };
  it("reads sender, subject and the new text only", () => {
    const m = parseIncoming(msg);
    expect(m.from).toBe("sana@sponsor.tn");
    expect(m.subject).toBe("Re: Partenariat");
    expect(m.messageId).toBe("<abc@mail>");
    expect(m.body).toBe("Bonjour, nous sommes intéressés.");
  });
  it("falls back to HTML", () => {
    const html: GmailMessage = { id: "m2", threadId: "t2", payload: { mimeType: "text/html", headers: [], parts: [{ mimeType: "text/html", body: { data: enc("<div>Hello<br>there &amp; you</div>") } }] } };
    expect(parseIncoming(html).body).toBe("Hello\nthere & you");
  });
  it("cuts English and Outlook quote headers", () => {
    expect(stripQuoted("Sounds good.\nOn Mon, Dec 8, 2026 at 10:00 Club <c@g.com>\nwrote:\n> old")).toBe("Sounds good.");
    expect(stripQuoted("Ok pour nous.\nDe : Club\nEnvoyé : lundi\nold")).toBe("Ok pour nous.");
  });
  it("ignores our own sent mail and drafts", () => {
    expect(isCandidateReply(msg, "club@gmail.com")).toBe(true);
    expect(isCandidateReply({ ...msg, labelIds: ["SENT"] }, "club@gmail.com")).toBe(false);
    expect(isCandidateReply(msg, "SANA@sponsor.tn")).toBe(false);
    expect(emailOf("plain@x.tn")).toBe("plain@x.tn");
  });
});

describe("unsubscribe links", () => {
  const org = "3f1e1d8c-1b2a-4c3d-9e8f-0a1b2c3d4e5f";
  it("round-trips and normalises the address", () => {
    expect(readUnsubscribeToken(unsubscribeToken(org, " Sana@Sponsor.tn "))).toEqual({ orgId: org, email: "sana@sponsor.tn" });
  });
  it("rejects a forged address", () => {
    const [, sig] = unsubscribeToken(org, "a@b.tn").split(".");
    const forged = `${Buffer.from(`${org}|victim@b.tn`).toString("base64url")}.${sig}`;
    expect(readUnsubscribeToken(forged)).toBeNull();
    expect(readUnsubscribeToken("garbage")).toBeNull();
  });
});

describe("autopilot digest", () => {
  const content = {
    sent: [{ prospectId: "p1", eventId: "e1", company: "Ooredoo", subject: "Re: Pack Or", amount: null, at: "2026-12-13T10:00:00Z" }],
    escalated: [{ prospectId: "p2", eventId: "e1", company: "Biat", reason: "Contract terms mentioned", at: "2026-12-13T11:00:00Z" }],
    waiting: [],
  };
  it("summarises the day with links", () => {
    const { subject, body } = digestEmail(content, "Club", "2026-12-13", "en", "https://app.tn/");
    expect(subject).toBe("Autopilot 2026-12-13: 1 sent, 1 to handle");
    expect(body).toContain("https://app.tn/events/e1/sponsors/p1/conversation");
    expect(body).toContain("Biat : Contract terms mentioned");
    expect(body).not.toMatch(/—/);
    expect(digestIsEmpty(content)).toBe(false);
    expect(digestIsEmpty({ sent: [], escalated: [], waiting: [] })).toBe(true);
  });
  it("computes local days in Tunis", () => {
    const at = new Date("2026-12-13T23:30:00Z"); // 00:30 on the 14th in Tunis (UTC+1)
    expect(dayIn("Africa/Tunis", at)).toBe("2026-12-14");
    expect(hourIn("Africa/Tunis", at)).toBe(0);
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
  });
});
