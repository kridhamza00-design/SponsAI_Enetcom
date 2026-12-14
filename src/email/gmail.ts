import "server-only";
import { decryptSecret } from "@/lib/crypto";
import type { Mailer } from "./mailer";

// Gmail via the REST API with OAuth2 (scopes: gmail.send, gmail.readonly). Implemented in the Gmail step.
export function gmailMailer(secretEnc: string): Mailer {
  void decryptSecret;
  void secretEnc;
  return { name: "gmail", async send() { return { status: "failed", error: "gmail not configured" }; } };
}
