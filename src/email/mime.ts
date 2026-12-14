// Pure helpers for Gmail: building outgoing RFC 5322 messages and reading incoming ones. No I/O here.

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
export const b64url = (s: string | Buffer) => Buffer.from(s).toString("base64url");

/** RFC 2047 encoded-word for non-ASCII header values. */
export function encodeHeader(v: string) {
  return /^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`;
}

function address(name: string | null, email: string) {
  if (!name) return email;
  const safe = name.replace(/["\\\r\n]/g, "");
  return /^[\x20-\x7e]*$/.test(safe) ? `"${safe}" <${email}>` : `${encodeHeader(safe)} <${email}>`;
}

const noCrlf = (v: string) => v.replace(/[\r\n]+/g, " ").trim();

export type MimeInput = {
  from: string; fromName: string | null; to: string; subject: string; body: string;
  inReplyTo?: string | null; references?: string | null; unsubscribeUrl?: string | null; date?: Date;
};

/** Plain-text UTF-8 message, base64 body, wrapped at 76 characters. */
export function buildMime(m: MimeInput) {
  const headers = [
    `From: ${address(m.fromName, noCrlf(m.from))}`,
    `To: ${noCrlf(m.to)}`,
    `Subject: ${encodeHeader(noCrlf(m.subject))}`,
    `Date: ${(m.date ?? new Date()).toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  if (m.inReplyTo) headers.push(`In-Reply-To: ${noCrlf(m.inReplyTo)}`, `References: ${noCrlf(m.references || m.inReplyTo)}`);
  if (m.unsubscribeUrl) headers.push(`List-Unsubscribe: <${noCrlf(m.unsubscribeUrl)}>`);
  const body = b64(m.body.replace(/\r?\n/g, "\r\n")).replace(/.{1,76}/g, "$&\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${body}`;
}

/* ───────── Incoming ───────── */
export type GmailPart = { mimeType?: string; filename?: string; headers?: { name: string; value: string }[]; body?: { data?: string; size?: number }; parts?: GmailPart[] };
export type GmailMessage = { id: string; threadId: string; labelIds?: string[]; internalDate?: string; snippet?: string; payload?: GmailPart };

export function header(msg: GmailMessage, name: string) {
  const h = msg.payload?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? null;
}

/** "Jane Doe <jane@x.tn>" -> "jane@x.tn" */
export function emailOf(v: string | null) {
  if (!v) return null;
  const m = v.match(/<([^>]+)>/);
  return (m ? m[1] : v).trim().toLowerCase() || null;
}

const decode = (data?: string) => (data ? Buffer.from(data, "base64url").toString("utf8") : "");

function findPart(p: GmailPart | undefined, type: string): GmailPart | null {
  if (!p) return null;
  if (p.mimeType === type && p.body?.data && !p.filename) return p;
  for (const c of p.parts ?? []) { const f = findPart(c, type); if (f) return f; }
  return null;
}

function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n").trim();
}

/** Keeps only what the sender wrote: drops the quoted history below "On ... wrote:" / "Le ... a écrit :" and "> " lines. */
export function stripQuoted(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const t = l.trim(), next = (lines[i + 1] ?? "").trim();
    const attribution = /(wrote|a écrit)\s*:\s*$/i;
    if (/^(On|Le) /i.test(t) && (attribution.test(t) || attribution.test(next))) break;
    if (/^-{2,}\s*(Original Message|Message d'origine)/i.test(l.trim())) break;
    if (/^(From|De)\s*:.+/i.test(l.trim()) && /^(Sent|Envoyé|Date)\s*:/i.test((lines[i + 1] ?? "").trim())) break;
    if (l.startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function bodyText(msg: GmailMessage) {
  const plain = findPart(msg.payload, "text/plain");
  if (plain) return decode(plain.body?.data);
  const html = findPart(msg.payload, "text/html");
  if (html) return htmlToText(decode(html.body?.data));
  return msg.payload?.body?.data ? decode(msg.payload.body.data) : msg.snippet ?? "";
}

export type Incoming = { id: string; threadId: string; from: string | null; subject: string | null; messageId: string | null; body: string; at: Date };

export function parseIncoming(msg: GmailMessage): Incoming {
  const full = bodyText(msg);
  const body = stripQuoted(full) || full.trim();
  return {
    id: msg.id, threadId: msg.threadId, from: emailOf(header(msg, "From")), subject: header(msg, "Subject"), messageId: header(msg, "Message-ID") ?? header(msg, "Message-Id"),
    body: body.slice(0, 20000), at: msg.internalDate ? new Date(Number(msg.internalDate)) : new Date(),
  };
}

/** Messages the organisation's own mailbox sent, drafts and spam are never treated as sponsor replies. */
export function isCandidateReply(msg: GmailMessage, ownAddress: string) {
  const labels = msg.labelIds ?? [];
  if (labels.includes("SENT") || labels.includes("DRAFT") || labels.includes("SPAM") || labels.includes("TRASH")) return false;
  const from = emailOf(header(msg, "From"));
  return !!from && from !== ownAddress.toLowerCase();
}
