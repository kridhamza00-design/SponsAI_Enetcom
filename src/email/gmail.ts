import "server-only";
import { decryptSecret } from "@/lib/crypto";
import type { Mailer } from "./mailer";
import { buildMime, b64url, header, type GmailMessage } from "./mime";

/*
 * Gmail through the REST API with OAuth 2.0.
 * The organisation's refresh token is stored encrypted in `integrations.secret_enc`; access tokens live in memory only.
 * Scopes: gmail.send to send, gmail.readonly to read replies, email to know which address was connected.
 */
export const GMAIL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"];
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export type GmailSecret = { refreshToken: string };

export function gmailConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
export function gmailRedirectUri() {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/integrations/gmail/callback`;
}

export function gmailAuthUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: gmailRedirectUri(), response_type: "code",
    scope: GMAIL_SCOPES.join(" "), access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return `${AUTH_URL}?${q}`;
}

export class GmailAuthError extends Error {}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string };
  if (!res.ok || !json.access_token) throw new GmailAuthError(json.error ?? `token ${res.status}`);
  return json;
}

/** Exchanges the authorization code. Returns the refresh token and the connected address. */
export async function exchangeCode(code: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: gmailRedirectUri() });
  if (!t.refresh_token) throw new GmailAuthError("no_refresh_token");
  const granted = (t.scope ?? "").split(" ");
  if (!granted.includes("https://www.googleapis.com/auth/gmail.send") || !granted.includes("https://www.googleapis.com/auth/gmail.readonly")) throw new GmailAuthError("missing_scope");
  const profile = await fetch(`${API}/profile`, { headers: { authorization: `Bearer ${t.access_token}` } }).then((r) => r.json()) as { emailAddress?: string; historyId?: string };
  if (!profile.emailAddress) throw new GmailAuthError("no_profile");
  cache.set(t.refresh_token, { token: t.access_token!, exp: Date.now() + (t.expires_in ?? 3600) * 1000 });
  return { refreshToken: t.refresh_token, email: profile.emailAddress.toLowerCase(), historyId: profile.historyId ?? null };
}

export async function revokeToken(refreshToken: string) {
  await fetch(`${REVOKE_URL}?token=${encodeURIComponent(refreshToken)}`, { method: "POST" }).catch(() => null);
}

const globalCache = globalThis as unknown as { gmailTokens?: Map<string, { token: string; exp: number }> };
const cache = (globalCache.gmailTokens ??= new Map());

async function accessToken(refreshToken: string) {
  const hit = cache.get(refreshToken);
  if (hit && hit.exp - 60_000 > Date.now()) return hit.token;
  const t = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
  cache.set(refreshToken, { token: t.access_token!, exp: Date.now() + (t.expires_in ?? 3600) * 1000 });
  return t.access_token!;
}

export class GmailApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

/** Thin client over the Gmail API for one connected mailbox. */
export function gmailApi(secretEnc: string) {
  const secret = JSON.parse(decryptSecret(secretEnc)) as GmailSecret;
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await accessToken(secret.refreshToken);
    const res = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) } });
    if (res.status === 401) { cache.delete(secret.refreshToken); throw new GmailAuthError("unauthorized"); }
    if (!res.ok) throw new GmailApiError(res.status, `${path}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    return res.json() as Promise<T>;
  }
  return {
    refreshToken: secret.refreshToken,
    profile: () => call<{ emailAddress: string; historyId: string }>("/profile"),
    message: (id: string, format: "full" | "metadata" = "full") => call<GmailMessage>(`/messages/${id}?format=${format}${format === "metadata" ? "&metadataHeaders=Message-ID&metadataHeaders=References" : ""}`),
    thread: (id: string) => call<{ id: string; messages?: GmailMessage[] }>(`/threads/${id}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=References`),
    /** Messages added since a history id. Throws GmailApiError(404) when that id is too old. */
    history: async (startHistoryId: string) => {
      const ids: string[] = [];
      let pageToken: string | undefined;
      let last = startHistoryId;
      do {
        const r = await call<{ history?: { messagesAdded?: { message: { id: string } }[] }[]; historyId: string; nextPageToken?: string }>(
          `/history?startHistoryId=${startHistoryId}&historyTypes=messageAdded&labelId=INBOX&maxResults=500${pageToken ? `&pageToken=${pageToken}` : ""}`);
        for (const h of r.history ?? []) for (const m of h.messagesAdded ?? []) ids.push(m.message.id);
        last = r.historyId; pageToken = r.nextPageToken;
      } while (pageToken);
      return { ids: [...new Set(ids)], historyId: last };
    },
    recent: async (query: string) => {
      const r = await call<{ messages?: { id: string }[] }>(`/messages?q=${encodeURIComponent(query)}&maxResults=100`);
      return (r.messages ?? []).map((m) => m.id);
    },
    send: (raw: string, threadId?: string | null) => call<{ id: string; threadId: string }>("/messages/send", { method: "POST", body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }) }),
  };
}

/** Sends from the organisation's Gmail. Replies stay in the same Gmail thread with proper In-Reply-To headers. */
export function gmailMailer(secretEnc: string, account: string): Mailer {
  return {
    name: "gmail",
    async send(mail) {
      let api: ReturnType<typeof gmailApi>;
      try { api = gmailApi(secretEnc); } catch { return { status: "failed", error: "gmail secret unreadable" }; }
      let inReplyTo = mail.inReplyTo ?? null, references: string | null = null;
      const threadId = mail.threadKey && !mail.threadKey.startsWith("mock-") ? mail.threadKey : null;
      if (threadId && !inReplyTo) {
        try {
          const th = await api.thread(threadId);
          const last = th.messages?.at(-1);
          if (last) { inReplyTo = header(last, "Message-ID"); references = [header(last, "References"), inReplyTo].filter(Boolean).join(" ") || null; }
        } catch { /* thread gone: send as a new conversation */ }
      }
      const raw = b64url(buildMime({ from: account, fromName: mail.fromName, to: mail.to, subject: mail.subject, body: mail.body, inReplyTo, references, unsubscribeUrl: mail.unsubscribeUrl }));
      try {
        const r = await api.send(raw, inReplyTo ? threadId : null);
        return { status: "sent", providerMessageId: r.id, threadKey: r.threadId };
      } catch (e) {
        // A refused request (auth, 4xx) sent nothing. A network error or 5xx may or may not have sent it.
        if (e instanceof GmailAuthError) return { status: "failed", error: "gmail authorization lost" };
        if (e instanceof GmailApiError && e.status < 500) return { status: "failed", error: e.message };
        return { status: "uncertain", error: e instanceof Error ? e.message : "unknown" };
      }
    },
  };
}
