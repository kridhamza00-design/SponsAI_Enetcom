import { describe, it, expect } from "vitest";
import { computeDashboard, type DashInput } from "@/domain/dashboard";

const now = new Date("2026-12-14T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

function base(): DashInput {
  return {
    now,
    events: [{ id: "e1", name: "Hack", status: "active", startsOn: "2027-03-20", targetAmount: 40000, briefConfirmed: true }],
    prospects: [
      { id: "p1", eventId: "e1", company: "Numeria", stage: "signed", firstContactAt: daysAgo(40), stageChangedAt: daysAgo(8) },
      { id: "p2", eventId: "e1", company: "Medina", stage: "negotiation", firstContactAt: daysAgo(30), stageChangedAt: daysAgo(2) },
      { id: "p3", eventId: "e1", company: "Atlas", stage: "reply_to_qualify", firstContactAt: daysAgo(6), stageChangedAt: daysAgo(1) },
      { id: "p4", eventId: "e1", company: "Edu", stage: "handshake_sent", firstContactAt: daysAgo(10), stageChangedAt: daysAgo(10) },
      { id: "p5", eventId: "e1", company: "Zitouna", stage: "lost", firstContactAt: daysAgo(25), stageChangedAt: daysAgo(22) },
      { id: "p6", eventId: "e1", company: "Jasmin", stage: "identified", firstContactAt: null, stageChangedAt: daysAgo(30) },
    ],
    deals: [
      { id: "d1", prospectId: "p1", status: "signed", proposed: 12000, contracted: 12000, inKind: 0, createdAt: daysAgo(15), signedAt: daysAgo(8), dueOn: "2026-12-01" },
      { id: "d2", prospectId: "p2", status: "negotiating", proposed: 25000, contracted: 0, inKind: 6000, createdAt: daysAgo(5), signedAt: null, dueOn: null },
      { id: "d3", prospectId: "p2", status: "cancelled", proposed: 99000, contracted: 99000, inKind: 0, createdAt: daysAgo(20), signedAt: null, dueOn: null },
    ],
    payments: [{ dealId: "d1", amount: 6000.5, receivedOn: "2026-12-05" }, { dealId: "d3", amount: 500, receivedOn: "2026-12-05" }],
    messages: [
      { id: "m1", prospectId: "p3", direction: "inbound", status: "received", classification: null, classificationConfirmed: false, sentAt: null, createdAt: daysAgo(1) },
      { id: "m2", prospectId: "p5", direction: "inbound", status: "received", classification: "refusal", classificationConfirmed: true, sentAt: null, createdAt: daysAgo(22) },
      { id: "m3", prospectId: "p4", direction: "outbound", status: "sent", classification: null, classificationConfirmed: false, sentAt: daysAgo(10), createdAt: daysAgo(10) },
    ],
    dossiers: [{ prospectId: "p1", status: "sent", sentAt: daysAgo(12) }, { prospectId: "p2", status: "sent", sentAt: daysAgo(10) }],
  };
}

describe("dashboard money", () => {
  it("keeps proposed, contracted and received apart and ignores cancelled deals", () => {
    const d = computeDashboard(base());
    expect(d.money.contracted).toBe(12000);
    expect(d.money.received).toBe(6000.5);
    expect(d.money.proposed).toBe(25000);
    expect(d.money.inKindOpen).toBe(6000);
    expect(d.money.outstanding).toBe(5999.5);
  });
  it("never counts a promise as received", () => {
    const input = base();
    input.payments = [];
    const d = computeDashboard(input);
    expect(d.money.received).toBe(0);
    expect(d.timeline.at(-1)!.received).toBe(0);
  });
});

describe("dashboard funnel", () => {
  it("counts each step from evidence and stays monotone", () => {
    const d = computeDashboard(base());
    const c = Object.fromEntries(d.funnel.map((f) => [f.key, f.count]));
    expect(c).toEqual({ contacted: 5, replied: 4, interested: 2, dossier: 2, negotiating: 2, signed: 1 });
    expect(d.counts.replyRate).toBeCloseTo(4 / 5);
  });
});

describe("dashboard goal", () => {
  it("dates milestones by the signature that crossed them", () => {
    const d = computeDashboard(base());
    expect(d.goal.milestones[0]).toMatchObject({ share: 0.25, amount: 10000 });
    expect(d.goal.milestones[0].reachedAt).toEqual(daysAgo(8));
    expect(d.goal.milestones[1].reachedAt).toBeNull();
    expect(d.goal.remaining).toBe(28000);
    expect(d.goal.daysLeft).toBeGreaterThan(90);
  });
});

describe("dashboard to-do", () => {
  it("lists overdue payments first, then replies, then follow-ups", () => {
    const d = computeDashboard(base());
    expect(d.todos.map((t) => `${t.kind}:${t.label}`)).toEqual(["overdue:Numeria", "reply:Atlas", "followup:Edu"]);
  });
});
