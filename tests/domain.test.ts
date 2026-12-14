import { describe, it, expect } from "vitest";
import { scoreMatch } from "@/domain/matching";
import { canMoveTo, type PipelineFacts } from "@/domain/pipeline";
import { preSendCheck } from "@/domain/outreach";
import { checkCapacity } from "@/domain/deals";
import { sumMoney, contentHash } from "@/lib/util";

const ev = { type: "hackathon", city: "Tunis", audienceTags: ["étudiants", "tech", "développeurs"], excludedSectors: ["Tabac"] };

describe("matching", () => {
  it("scores documented criteria 0-2 and totals out of 6", () => {
    const r = scoreMatch(ev, { sector: "Télécom", territories: ["Tunis"], audienceTags: ["Étudiants", "tech"] },
      [{ kind: "sponsorship", statement: "Partenaire d'un hackathon étudiant", verification: "verified", year: 2025, sourceUrl: "https://x.example" }]);
    expect([r.audience.score, r.territory.score, r.fit.score, r.total]).toEqual([2, 2, 2, 6]);
  });
  it("ignores unverified facts and leaves total empty when a criterion is undocumented", () => {
    const r = scoreMatch(ev, { sector: "Banque", territories: ["Tunisie"], audienceTags: ["familles"] },
      [{ kind: "sponsorship", statement: "Sponsor d'un hackathon", verification: "unverified", year: null, sourceUrl: null }]);
    expect(r.fit.score).toBeNull();
    expect(r.total).toBeNull();
    expect(r.territory.score).toBe(1);
    expect(r.audience.score).toBe(0);
  });
  it("blocks excluded sectors before scoring", () => {
    const r = scoreMatch(ev, { sector: "tabac", territories: ["Tunis"], audienceTags: ["tech"] }, []);
    expect(r.blocked).toBeTruthy();
    expect(r.total).toBeNull();
  });
});

describe("pipeline gates", () => {
  const base: PipelineFacts = { stage: "handshake_sent", handshakeSent: true, hasInbound: false, confirmedInterest: false, qualificationConfirmed: false, approvedDossier: false, sentDossier: false, dealStatus: null, contractOnFile: false };
  it("refuses to jump to interest without a confirmed interested reply", () => {
    expect(canMoveTo(base, "interested")).toEqual({ ok: false, reason: "gate.needInterest" });
    expect(canMoveTo({ ...base, confirmedInterest: true }, "interested").ok).toBe(true);
  });
  it("requires a signed deal with a contract to reach signed", () => {
    expect(canMoveTo({ ...base, dealStatus: "signed" }, "signed").ok).toBe(false);
    expect(canMoveTo({ ...base, dealStatus: "signed", contractOnFile: true }, "signed").ok).toBe(true);
  });
  it("never lets a signed deal be marked lost", () => {
    expect(canMoveTo({ ...base, stage: "signed" }, "lost").ok).toBe(false);
  });
});

describe("pre-send check", () => {
  const ok = { status: "approved", contentHash: "a", approvedHash: "a", toEmail: "x@y.example", suppressed: false, sentToday: 0, newRecipientsToday: 0, isNewRecipient: true, newerInboundSinceDraft: false };
  it("passes when the current revision is approved", () => expect(preSendCheck(ok)).toEqual([]));
  it("blocks a message edited after approval", () => expect(preSendCheck({ ...ok, contentHash: "b" })).toContain("send.notApproved"));
  it("blocks opt-outs, quotas and new replies", () => {
    expect(preSendCheck({ ...ok, suppressed: true })).toContain("send.suppressed");
    expect(preSendCheck({ ...ok, newRecipientsToday: 5 })).toContain("send.newRecipientLimit");
    expect(preSendCheck({ ...ok, sentToday: 10 })).toContain("send.dailyLimit");
    expect(preSendCheck({ ...ok, newerInboundSinceDraft: true })).toContain("send.newReply");
    expect(preSendCheck({ ...ok, status: "sent" })).toContain("send.alreadySent");
  });
});

describe("capacity and exclusivity", () => {
  const cap = [
    { benefitId: "naming", name: "Naming", total: 1, exclusive: true, held: 1, heldByOtherDeals: 1 },
    { benefitId: "stand", name: "Stand", total: 6, exclusive: false, held: 5, heldByOtherDeals: 5 },
  ];
  it("refuses a second exclusivity", () => expect(checkCapacity([{ benefitId: "naming", quantity: 1 }], cap)[0]).toMatch(/exclusivit/));
  it("refuses over-allocation", () => expect(checkCapacity([{ benefitId: "stand", quantity: 2 }], cap)).toHaveLength(1));
  it("accepts what fits", () => expect(checkCapacity([{ benefitId: "stand", quantity: 1 }], cap)).toEqual([]));
});

describe("money and hashing", () => {
  it("sums decimals without float drift", () => expect(sumMoney(["0.1", "0.2", 1000.005])).toBe(1000.305));
  it("hash changes with content", () => expect(contentHash("a", "b")).not.toBe(contentHash("a", "c")));
});

import { advanceTo, isSponsorStage } from "@/domain/pipeline";
describe("sponsor stages", () => {
  it("only moves forward and never leaves lost", () => {
    expect(advanceTo("negotiation", "qualification")).toBe("negotiation");
    expect(advanceTo("interested", "dossier_sent")).toBe("dossier_sent");
    expect(advanceTo("lost", "signed")).toBe("lost");
  });
  it("shows a company in Sponsors only after confirmed interest", () => {
    expect(isSponsorStage("reply_to_qualify")).toBe(false);
    expect(isSponsorStage("interested")).toBe(true);
    expect(isSponsorStage("lost")).toBe(false);
  });
});
