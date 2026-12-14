export const STAGES = [
  "identified", "selected", "handshake_sent", "reply_to_qualify", "interested", "qualification",
  "dossier_ready", "dossier_sent", "negotiation", "agreed", "signed", "lost",
] as const;
export type Stage = (typeof STAGES)[number];

/** Kanban columns group the fine-grained stages. */
export const COLUMNS: { key: string; stages: Stage[]; tone: string }[] = [
  { key: "targets", stages: ["identified", "selected"], tone: "sky" },
  { key: "contacted", stages: ["handshake_sent", "reply_to_qualify"], tone: "lilac" },
  { key: "qualifying", stages: ["interested", "qualification"], tone: "butter" },
  { key: "dossier", stages: ["dossier_ready", "dossier_sent"], tone: "peach" },
  { key: "negotiation", stages: ["negotiation", "agreed"], tone: "blush" },
  { key: "won", stages: ["signed"], tone: "sage" },
];

export type PipelineFacts = {
  stage: Stage;
  handshakeSent: boolean;
  hasInbound: boolean;
  confirmedInterest: boolean;
  qualificationConfirmed: boolean;
  approvedDossier: boolean;
  sentDossier: boolean;
  dealStatus: "proposed" | "negotiating" | "agreed" | "signed" | "cancelled" | null;
  contractOnFile: boolean;
};

/**
 * Server-side gate for moving a prospect (spec 7.2): drag-and-drop never replaces the evidence required
 * for "interest confirmed", "sent" or "signed". Returns the reason when the move is refused.
 */
export function canMoveTo(f: PipelineFacts, to: Stage): { ok: true } | { ok: false; reason: string } {
  if (to === f.stage) return { ok: true };
  switch (to) {
    case "identified":
    case "selected":
      return f.handshakeSent && f.stage !== "lost" ? no("gate.alreadyContacted") : { ok: true };
    case "lost":
      return f.stage === "signed" ? no("gate.signedFinal") : { ok: true };
    case "handshake_sent":
      return f.handshakeSent ? { ok: true } : no("gate.needHandshake");
    case "reply_to_qualify":
      return f.hasInbound ? { ok: true } : no("gate.needReply");
    case "interested":
    case "qualification":
      return f.confirmedInterest ? { ok: true } : no("gate.needInterest");
    case "dossier_ready":
      return f.approvedDossier ? { ok: true } : no("gate.needApprovedDossier");
    case "dossier_sent":
      return f.sentDossier ? { ok: true } : no("gate.needSentDossier");
    case "negotiation":
      return f.sentDossier || f.dealStatus ? { ok: true } : no("gate.needSentDossier");
    case "agreed":
      return f.dealStatus === "agreed" || f.dealStatus === "signed" ? { ok: true } : no("gate.needAgreedDeal");
    case "signed":
      return f.dealStatus === "signed" && f.contractOnFile ? { ok: true } : no("gate.needSignedContract");
  }
}
const no = (reason: string) => ({ ok: false as const, reason });

/** Reply categories that unlock qualification (spec 2.2.3). Opens, clicks and auto-replies never do. */
export const UNLOCKING_REPLIES = ["interest", "dossier_request"] as const;

/** Stages where a company has replied with confirmed interest: it lives in the event's Sponsors tab. */
export const SPONSOR_STAGES = ["interested", "qualification", "dossier_ready", "dossier_sent", "negotiation", "agreed", "signed"] as const satisfies readonly Stage[];
export const isSponsorStage = (s: string) => (SPONSOR_STAGES as readonly string[]).includes(s);
/** Simple lanes shown in the Sponsors tab. */
export const SPONSOR_LANES = [
  { key: "qualifying", stages: ["interested", "qualification"], tone: "butter" },
  { key: "dossier", stages: ["dossier_ready", "dossier_sent"], tone: "peach" },
  { key: "negotiation", stages: ["negotiation", "agreed"], tone: "blush" },
  { key: "won", stages: ["signed"], tone: "sage" },
] as const;
/** Moves a relationship forward only, never backward (and never out of "lost"). */
export function advanceTo(current: Stage, to: Stage): Stage {
  if (current === "lost") return current;
  return STAGES.indexOf(to) > STAGES.indexOf(current) ? to : current;
}
