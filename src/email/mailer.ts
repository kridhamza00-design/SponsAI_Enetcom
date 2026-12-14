import "server-only";
import { randomToken } from "@/lib/util";

export type OutgoingMail = { from: string; fromName: string; to: string; subject: string; body: string; threadKey?: string | null; inReplyTo?: string | null; unsubscribeUrl: string };
export type SendResult = { status: "sent"; providerMessageId: string; threadKey: string } | { status: "failed" | "uncertain"; error: string };

export interface Mailer {
  readonly name: string;
  send(mail: OutgoingMail): Promise<SendResult>;
}

/** Demo outbox: records the message as sent without contacting anyone. */
export const mockMailer: Mailer = {
  name: "mock",
  async send(mail) {
    return { status: "sent", providerMessageId: `mock-${randomToken(9)}`, threadKey: mail.threadKey ?? `mock-thread-${randomToken(9)}` };
  },
};
