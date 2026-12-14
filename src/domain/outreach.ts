/** Sending limits from spec 2.2.6 bis (initial risk-control choices). */
export const LIMITS = { newRecipientsPerDay: 5, messagesPerDay: 10 };

export type SendCheckInput = {
  status: string;
  contentHash: string;
  approvedHash: string | null;
  toEmail: string | null;
  suppressed: boolean;
  sentToday: number;
  newRecipientsToday: number;
  isNewRecipient: boolean;
  newerInboundSinceDraft: boolean;
};

/** Re-check right before transmission (rule 3): approval of the current revision, opt-outs, quotas, new replies. */
export function preSendCheck(i: SendCheckInput): string[] {
  const errors: string[] = [];
  if (i.status === "sent") errors.push("send.alreadySent");
  if (!i.approvedHash || i.approvedHash !== i.contentHash) errors.push("send.notApproved");
  if (!i.toEmail) errors.push("send.noRecipient");
  if (i.suppressed) errors.push("send.suppressed");
  if (i.sentToday >= LIMITS.messagesPerDay) errors.push("send.dailyLimit");
  if (i.isNewRecipient && i.newRecipientsToday >= LIMITS.newRecipientsPerDay) errors.push("send.newRecipientLimit");
  if (i.newerInboundSinceDraft) errors.push("send.newReply");
  return errors;
}
