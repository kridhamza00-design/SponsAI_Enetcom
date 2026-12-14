import "server-only";
import { z } from "zod";
import { generate, external } from "./client";
import type { OrgContext } from "@/db";
import type { OrgDna, EventBrief, DossierContent, SponsorQualification } from "@/db/schema";

type Lang = "fr" | "en";
const langLine = (l: Lang) => (l === "fr" ? "Rédigez en français, avec vouvoiement." : "Write in English.");
const j = (v: unknown) => JSON.stringify(v, null, 2);

/* ── 1. Organisation DNA synthesis ── */
export const DnaSummarySchema = z.object({
  summary: z.string(), strengths: z.array(z.string()), tags: z.array(z.string()), openQuestions: z.array(z.string()),
});
export async function synthesizeDna(ctx: OrgContext, orgName: string, dna: OrgDna, lang: Lang) {
  return generate({
    ctx, eventId: null, operation: "dna_summary", schema: DnaSummarySchema,
    context: `Organisation: ${orgName}\nQuestionnaire answers:\n${j(dna)}`,
    task: `Summarise this organisation's identity for sponsorship purposes in 3-4 sentences, list 3-5 strengths a sponsor would value, 4-8 short audience/sector tags, and up to 3 open questions whose answers would most improve personalisation. Only use the answers given. ${langLine(lang)}`,
    mock: () => {
      const fr = lang === "fr";
      const bits = [dna.orgType, dna.sector, dna.city || dna.territory].filter(Boolean).join(" · ");
      return {
        summary: fr
          ? `${orgName} est une structure${bits ? ` (${bits})` : ""} dont la mission est : ${dna.mission || "à préciser"}. Elle s'adresse à ${dna.audience || "un public à préciser"}${dna.audienceSize ? ` (${dna.audienceSize})` : ""}. Ses objectifs de partenariat : ${dna.objectives || "à préciser"}.`
          : `${orgName} is an organisation${bits ? ` (${bits})` : ""} whose mission is: ${dna.mission || "to be specified"}. It reaches ${dna.audience || "an audience to be specified"}${dna.audienceSize ? ` (${dna.audienceSize})` : ""}. Partnership goals: ${dna.objectives || "to be specified"}.`,
        strengths: [dna.experience, dna.resources, dna.audience, dna.values].filter((x): x is string => !!x).map((x) => x.split(/[.;\n]/)[0].trim()).slice(0, 4),
        tags: [dna.sector, dna.city, dna.orgType, ...(dna.audience?.split(/[,;]/) ?? [])].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase()).slice(0, 8),
        openQuestions: [
          !dna.pastSponsors && (fr ? "Quels partenaires vous ont déjà soutenus, et sous quelle forme ?" : "Which partners have supported you before, and how?"),
          !dna.audienceSize && (fr ? "Quelle est la taille moyenne de votre audience par événement ?" : "What is your typical audience size per event?"),
          !dna.values && (fr ? "Quelles valeurs un partenaire doit-il partager avec vous ?" : "Which values must a partner share with you?"),
        ].filter((x): x is string => !!x),
      };
    },
  });
}

/* ── 2. Event brief + suggested packages ── */
export const BriefSchema = z.object({
  pitch: z.string(), audienceValue: z.string(), valueProps: z.array(z.string()), idealPartners: z.array(z.string()),
  negotiationLimits: z.array(z.string()), openPoints: z.array(z.string()),
  packages: z.array(z.object({ name: z.string(), price: z.number(), description: z.string(), benefits: z.array(z.object({ name: z.string(), quantity: z.number().int() })) })),
});
type BriefInput = {
  orgName: string; dnaSummary: string; event: Record<string, unknown>;
  needs: { kind: string; label: string; amount: number | null; quantity: number | null }[];
  benefits: { name: string; category: string; quantityTotal: number; unitValue: number; unitCost: number; exclusive: boolean }[];
  targetAmount: number; currency: string;
};
export async function generateBrief(ctx: OrgContext, eventId: string, input: BriefInput, lang: Lang) {
  return generate({
    ctx, eventId, operation: "event_brief", schema: BriefSchema,
    context: `Organisation: ${input.orgName}\nOrganisation profile: ${input.dnaSummary}\nEvent:\n${j(input.event)}\nNeeds:\n${j(input.needs)}\nAvailable counterparts (inventory):\n${j(input.benefits)}\nSponsorship target: ${input.targetAmount} ${input.currency}`,
    task: `Build the internal sponsorship brief for this event: a 2-3 sentence pitch, why the audience is valuable, 3-5 value propositions, 3-5 ideal partner profiles (sectors, not company names), negotiation limits drawn from the constraints and inventory (never below cost, respect exclusivities), and open points. Then propose 3 tiered packages using ONLY counterparts from the inventory with quantities within availability; price each package in ${input.currency} so the tiers together can plausibly reach the target. ${langLine(lang)}`,
    mock: () => mockBrief(input, lang),
  });
}
function mockBrief(input: BriefInput, lang: Lang) {
  const fr = lang === "fr";
  const ev = input.event as { name?: string; type?: string; city?: string; audienceSize?: number; audienceDescription?: string; constraints?: string };
  const b = [...input.benefits].sort((a, c) => c.unitValue - a.unitValue);
  const tiers = fr ? ["Partenaire Or", "Partenaire Argent", "Partenaire Bronze"] : ["Gold partner", "Silver partner", "Bronze partner"];
  const shares = [0.5, 0.3, 0.2];
  const packages = tiers.map((name, i) => {
    const inc = b.filter((_, k) => k >= i).slice(0, 4 - i).map((x) => ({ name: x.name, quantity: Math.max(1, Math.floor(x.quantityTotal / (x.exclusive ? x.quantityTotal : 3))) }));
    const price = Math.max(500, Math.round((input.targetAmount * shares[i]) / 100) * 100);
    return { name, price, description: fr ? `Visibilité ${["maximale", "renforcée", "essentielle"][i]} auprès du public de ${ev.name}.` : `${["Maximum", "Strong", "Essential"][i]} visibility with the ${ev.name} audience.`, benefits: inc };
  });
  return {
    pitch: fr
      ? `${ev.name} réunit ${ev.audienceSize ?? "un public ciblé"} participants${ev.city ? ` à ${ev.city}` : ""}. Porté par ${input.orgName}, l'événement offre aux partenaires une rencontre directe avec ${ev.audienceDescription || "son audience"}.`
      : `${ev.name} brings together ${ev.audienceSize ?? "a targeted group of"} attendees${ev.city ? ` in ${ev.city}` : ""}. Run by ${input.orgName}, it gives partners direct access to ${ev.audienceDescription || "its audience"}.`,
    audienceValue: ev.audienceDescription || (fr ? "Audience à préciser." : "Audience to be specified."),
    valueProps: fr
      ? ["Contact direct et qualifié avec le public", "Association à un projet local engagé", "Contenus et visibilité avant, pendant et après l'événement"]
      : ["Direct, qualified contact with attendees", "Association with a committed local project", "Visibility before, during and after the event"],
    idealPartners: fr ? ["Télécoms et technologie", "Banques et assurances", "Agroalimentaire et distribution"] : ["Telecom and technology", "Banking and insurance", "Food and retail"],
    negotiationLimits: [
      ...(ev.constraints ? [ev.constraints] : []),
      ...input.benefits.filter((x) => x.exclusive).map((x) => (fr ? `${x.name} : exclusivité, un seul partenaire` : `${x.name}: exclusive, one partner only`)),
      fr ? "Aucune contrepartie cédée en dessous de son coût de réalisation" : "No counterpart below its delivery cost",
    ],
    openPoints: input.needs.length === 0 ? [fr ? "Besoins en nature non renseignés" : "In-kind needs not specified"] : [],
    packages,
  };
}

/* ── 3. Handshake email ── */
export const EmailSchema = z.object({ subject: z.string(), body: z.string() });
type HandshakeInput = {
  orgName: string; senderName: string; event: { name: string; type: string; city: string | null; startsOn: string | null; audienceSize: number | null; audienceDescription: string | null; website: string | null };
  brief: EventBrief | null; company: { name: string; sector: string }; verifiedFacts: string[]; contactName: string | null;
};
export async function draftHandshake(ctx: OrgContext, eventId: string, input: HandshakeInput, lang: Lang) {
  return generate({
    ctx, eventId, operation: "handshake", schema: EmailSchema,
    context: `Organisation: ${input.orgName} (sender: ${input.senderName})\nEvent: ${j(input.event)}\nInternal brief: ${j(input.brief)}\nTarget company: ${input.company.name} (${input.company.sector})\nVerified facts about the company (the only facts you may cite):\n${input.verifiedFacts.map((f) => "- " + f).join("\n") || "(none)"}\nContact name: ${input.contactName ?? "unknown"}`,
    task: `Write a short first-contact email (the "handshake"), 90-140 words, no attachment, no full proposal, no prices. Include: a one-line introduction of the organisation and event, one relevance reason grounded in a verified fact (if none, use the sector fit and phrase it as a question), a hint of mutual benefit, and ONE simple question asking whether they are open to discussing it or who the right person is. Sign with the sender name and "${input.orgName} via SponsAi". ${langLine(lang)}`,
    mock: () => {
      const fr = lang === "fr";
      const hello = input.contactName ? (fr ? `Bonjour ${input.contactName},` : `Hello ${input.contactName},`) : fr ? "Bonjour," : "Hello,";
      const fact = input.verifiedFacts[0];
      const reason = fact
        ? (fr ? `Nous avons noté un engagement de votre part qui rejoint directement le nôtre : ${lcFirst(fact)}.` : `We noted that ${lcFirst(fact)}, which aligns closely with our work.`)
        : (fr ? `Votre activité dans le secteur ${input.company.sector} pourrait-elle rejoindre les attentes de notre public ?` : `Could your work in ${input.company.sector} resonate with our audience?`);
      const when = input.event.startsOn ? (fr ? ` le ${input.event.startsOn}` : ` on ${input.event.startsOn}`) : "";
      return fr ? {
        subject: `${input.event.name} × ${input.company.name} : un partenariat à explorer ?`,
        body: `${hello}\n\nJe suis ${input.senderName}, de ${input.orgName}. Nous organisons ${input.event.name}${input.event.city ? ` à ${input.event.city}` : ""}${when}, qui réunira ${input.event.audienceSize ?? "un public ciblé de"} participants${input.event.audienceDescription ? ` : ${input.event.audienceDescription}` : ""}.\n\n${reason} Nous pensons qu'un partenariat pourrait créer une vraie valeur pour vos équipes comme pour notre public.\n\nSeriez-vous ouvert(e) à un court échange à ce sujet, ou pourriez-vous m'orienter vers la bonne personne ?\n\nBien cordialement,\n${input.senderName}\n${input.orgName} via SponsAi`,
      } : {
        subject: `${input.event.name} × ${input.company.name}: a partnership worth exploring?`,
        body: `${hello}\n\nI'm ${input.senderName} from ${input.orgName}. We're organising ${input.event.name}${input.event.city ? ` in ${input.event.city}` : ""}${when}, bringing together ${input.event.audienceSize ?? "a targeted group of"} attendees${input.event.audienceDescription ? `: ${input.event.audienceDescription}` : ""}.\n\n${reason} We believe a partnership could create real value for your teams and for our audience.\n\nWould you be open to a short conversation, or could you point me to the right person?\n\nBest regards,\n${input.senderName}\n${input.orgName} via SponsAi`,
      };
    },
  });
}
const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, "");

/* ── 4. Reply classification ── */
export const ReplyClassSchema = z.object({
  category: z.enum(["interest", "dossier_request", "question", "redirect", "auto_reply", "refusal", "unsubscribe"]),
  confidence: z.enum(["low", "medium", "high"]), summary: z.string(), redirectTo: z.string().nullable(),
});
export async function classifyReply(ctx: OrgContext, eventId: string, replyText: string, lang: Lang) {
  return generate({
    ctx, eventId, operation: "classify_reply", schema: ReplyClassSchema,
    context: external("sponsor_reply", replyText),
    task: `Classify this reply to a sponsorship first-contact email. Replies may be in French, Arabic, Tunisian darija (Arabic or Latin script) or English. Categories: interest (positive, wants to talk), dossier_request (asks for the deck/proposal), question (asks something without clear interest), redirect (points to another person; put that contact in redirectTo), auto_reply (out-of-office/automatic), refusal (declines), unsubscribe (asks not to be contacted). When unsure, use "question" with low confidence. Give a one-sentence summary. ${langLine(lang)}`,
    mock: () => mockClassify(replyText),
  });
}
export function mockClassify(text: string): z.infer<typeof ReplyClassSchema> {
  const t = text.toLowerCase();
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? null;
  let category: z.infer<typeof ReplyClassSchema>["category"] = "question";
  let confidence: "low" | "medium" | "high" = "low";
  if (has("désinscri", "unsubscribe", "ne plus me contacter", "stop", "retirez")) { category = "unsubscribe"; confidence = "high"; }
  else if (has("absent", "out of office", "réponse automatique", "automatic reply", "congé")) { category = "auto_reply"; confidence = "high"; }
  else if (has("pas intéress", "not interested", "malheureusement", "unfortunately", "décliner", "ma3andnech", "mouch mouhtam", "la merci", "pas possible cette année")) { category = "refusal"; confidence = "medium"; }
  else if (email && has("contacter", "contact", "collègue", "colleague", "responsable", "charge")) { category = "redirect"; confidence = "medium"; }
  else if (has("dossier", "deck", "proposition", "brochure", "envoyez", "send us", "plaquette")) { category = "dossier_request"; confidence = "medium"; }
  else if (has("intéress", "interested", "volontiers", "avec plaisir", "happy to", "yes", "oui", "n7ebou", "ahla")) { category = "interest"; confidence = "medium"; }
  return { category, confidence, summary: text.replace(/\s+/g, " ").slice(0, 160), redirectTo: category === "redirect" ? email : null };
}

/* ── 5. Sponsor qualification extraction ── */
export const QualificationSchema = z.object({
  objectives: z.string(), audienceSought: z.string(), contributionTypes: z.array(z.string()), budgetRange: z.string(),
  timeline: z.string(), requirements: z.string(), decisionProcess: z.string(), unknowns: z.array(z.string()),
});
export async function extractQualification(ctx: OrgContext, eventId: string, company: string, replies: string[], previous: SponsorQualification | null, lang: Lang) {
  return generate({
    ctx, eventId, operation: "qualification", schema: QualificationSchema,
    context: `Company: ${company}\nPrevious confirmed qualification: ${j(previous)}\n${replies.map((r, i) => external(`reply_${i + 1}`, r)).join("\n")}`,
    task: `Extract what the sponsor has actually said about: objectives, audience sought, contribution types (cash, in-kind, service), budget range, timeline, requirements, decision process. Keep figures and dates exactly as written. Use an empty string when not stated; never guess. List in "unknowns" the questions still open that would change the proposal. ${langLine(lang)}`,
    mock: () => {
      const all = replies.join("\n");
      const money = all.match(/\d[\d\s.,]*\s?(k|K|TND|DT|dinars?|€|EUR)/)?.[0] ?? "";
      const fr = lang === "fr";
      return {
        objectives: previous?.objectives ?? "", audienceSought: previous?.audienceSought ?? "",
        contributionTypes: /nature|produit|matériel|in-kind|product/i.test(all) ? ["in_kind"] : /\d/.test(money) ? ["cash"] : [],
        budgetRange: money || previous?.budgetRange || "", timeline: previous?.timeline ?? "", requirements: previous?.requirements ?? "", decisionProcess: previous?.decisionProcess ?? "",
        unknowns: fr
          ? ["Quels objectifs prioritaires pour ce partenariat (notoriété, recrutement, ventes) ?", "Quelle fourchette budgétaire est envisageable ?", "Qui valide la décision et dans quel délai ?"]
          : ["What are the priority goals (awareness, hiring, sales)?", "What budget range is possible?", "Who decides, and by when?"],
      };
    },
  });
}

/* ── 6. Dedicated dossier ── */
export const DossierSchema = z.object({
  title: z.string(), intro: z.string(), whyYou: z.string(), audience: z.string(), mutualBenefits: z.array(z.string()),
  options: z.array(z.object({ name: z.string(), price: z.number(), includes: z.array(z.string()), rationale: z.string() })),
  activation: z.array(z.string()), limits: z.array(z.string()), questions: z.array(z.string()), nextSteps: z.string(),
});
type DossierInput = {
  orgName: string; dnaSummary: string; event: Record<string, unknown>; brief: EventBrief | null;
  company: { name: string; sector: string }; verifiedFacts: string[]; qualification: SponsorQualification;
  packages: { name: string; price: number; includes: string[] }[]; currency: string;
};
export async function generateDossier(ctx: OrgContext, eventId: string, input: DossierInput, lang: Lang) {
  return generate({
    ctx, eventId, operation: "dossier", schema: DossierSchema,
    context: `Organisation: ${input.orgName}\nProfile: ${input.dnaSummary}\nEvent: ${j(input.event)}\nInternal brief: ${j(input.brief)}\nSponsor: ${input.company.name} (${input.company.sector})\nVerified facts about the sponsor:\n${input.verifiedFacts.map((f) => "- " + f).join("\n") || "(none)"}\nSponsor qualification (what they told us): ${j(input.qualification)}\nAvailable packages: ${j(input.packages)}\nCurrency: ${input.currency}`,
    task: `Write a sponsorship dossier dedicated to this sponsor. It must reflect both sides: the organiser's confirmed capacities and the sponsor's stated needs. Propose 2-3 options built from the available packages (you may adapt quantities but not invent counterparts), each with a rationale tied to the sponsor's objectives. Keep unknowns explicit as questions; never present estimates as acquired. No promises of results. ${langLine(lang)}`,
    mock: () => mockDossier(input, lang),
  });
}
function mockDossier(input: DossierInput, lang: Lang): DossierContent {
  const fr = lang === "fr";
  const ev = input.event as { name?: string; city?: string; audienceSize?: number; audienceDescription?: string; startsOn?: string };
  const q = input.qualification;
  return {
    title: fr ? `${ev.name} × ${input.company.name} — proposition de partenariat` : `${ev.name} × ${input.company.name} — partnership proposal`,
    intro: input.brief?.pitch ?? "",
    whyYou: input.verifiedFacts.length
      ? (fr ? `Nous vous proposons ce partenariat car ${lcFirst(input.verifiedFacts[0])}.` : `We are proposing this partnership because ${lcFirst(input.verifiedFacts[0])}.`) + (q.objectives ? (fr ? ` Vous nous avez indiqué viser : ${q.objectives}.` : ` You told us your goal is: ${q.objectives}.`) : "")
      : (fr ? `Votre activité (${input.company.sector}) rejoint le public de l'événement.` : `Your activity (${input.company.sector}) matches the event audience.`),
    audience: input.brief?.audienceValue ?? String(ev.audienceDescription ?? ""),
    mutualBenefits: input.brief?.valueProps ?? [],
    options: input.packages.slice(0, 3).map((p) => ({ name: p.name, price: p.price, includes: p.includes, rationale: fr ? `Adapté à ${q.contributionTypes.includes("in_kind") ? "un apport en nature complété" : "un soutien financier"}${q.budgetRange ? ` dans une fourchette de ${q.budgetRange}` : ""}.` : `Fits ${q.contributionTypes.includes("in_kind") ? "an in-kind contribution" : "financial support"}${q.budgetRange ? ` within ${q.budgetRange}` : ""}.` })),
    activation: fr ? ["Annonce conjointe sur nos réseaux avant l'événement", "Présence de vos équipes sur place", "Bilan de visibilité après l'événement"] : ["Joint announcement before the event", "Your team on site", "Visibility report after the event"],
    limits: input.brief?.negotiationLimits ?? [],
    questions: q.unknowns,
    nextSteps: fr ? "Nous vous proposons un échange de 20 minutes pour ajuster l'option la plus pertinente." : "We suggest a 20-minute call to tailor the most relevant option.",
  };
}

/* ── 7. Negotiation copilot ── */
export const CopilotSchema = z.object({
  summary: z.string(), suggestedReply: z.string(),
  concessions: z.array(z.object({ text: z.string(), impact: z.string() })), warnings: z.array(z.string()),
});
type CopilotInput = {
  orgName: string; company: string; limits: string[]; deal: Record<string, unknown>; inventory: { name: string; available: number; unitCost: number; exclusive: boolean }[];
  thread: { direction: string; body: string }[];
};
export async function negotiationCopilot(ctx: OrgContext, eventId: string, input: CopilotInput, lang: Lang) {
  const lastInbound = [...input.thread].reverse().find((m) => m.direction === "inbound");
  return generate({
    ctx, eventId, operation: "copilot", schema: CopilotSchema,
    context: `Organisation: ${input.orgName}\nSponsor: ${input.company}\nNegotiation limits: ${j(input.limits)}\nCurrent deal: ${j(input.deal)}\nInventory remaining: ${j(input.inventory)}\nThread (oldest first):\n${input.thread.map((m) => (m.direction === "inbound" ? external("sponsor", m.body) : `[organiser]\n${m.body}`)).join("\n")}`,
    task: `Act as a negotiation copilot for the organiser. Summarise where the negotiation stands, draft a reply to the sponsor's latest message, and suggest up to 3 concessions that stay within the limits and inventory, each with its cost/impact. Add warnings if the sponsor asks for something that breaks a limit, an exclusivity, or exceeds availability. You propose; the organiser decides. ${langLine(lang)}`,
    mock: () => {
      const fr = lang === "fr";
      const cheap = [...input.inventory].filter((i) => i.available > 0 && !i.exclusive).sort((a, b) => a.unitCost - b.unitCost).slice(0, 2);
      return {
        summary: fr ? `Discussion en cours avec ${input.company}. ${lastInbound ? "Dernier message du sponsor : " + lastInbound.body.slice(0, 120) + "…" : "Aucune réponse récente du sponsor."}` : `Ongoing discussion with ${input.company}. ${lastInbound ? "Sponsor's last message: " + lastInbound.body.slice(0, 120) + "…" : "No recent reply from the sponsor."}`,
        suggestedReply: fr ? `Bonjour,\n\nMerci pour votre retour. Nous pouvons adapter la proposition afin qu'elle corresponde au mieux à vos priorités. Pourriez-vous nous confirmer les éléments qui comptent le plus pour vous, afin que nous vous envoyions une version ajustée ?\n\nBien cordialement,\n${input.orgName}` : `Hello,\n\nThank you for your feedback. We can adapt the proposal to match your priorities. Could you confirm what matters most to you so we can send an adjusted version?\n\nBest regards,\n${input.orgName}`,
        concessions: cheap.map((c) => ({ text: fr ? `Ajouter 1 × ${c.name}` : `Add 1 × ${c.name}`, impact: fr ? `Coût de réalisation ${c.unitCost} TND, ${c.available} restant(s)` : `Delivery cost ${c.unitCost} TND, ${c.available} left` })),
        warnings: input.limits.length ? [] : [fr ? "Aucune limite de négociation définie dans le brief." : "No negotiation limits defined in the brief."],
      };
    },
  });
}

/* ── 8. Company extraction from an official web page ── */
export const CompanyExtractSchema = z.object({
  name: z.string(), sector: z.string(), city: z.string(), description: z.string(),
  audienceTags: z.array(z.string()), territories: z.array(z.string()),
  facts: z.array(z.object({ kind: z.enum(["sponsorship", "csr", "territory", "marketing", "objective", "audience"]), statement: z.string(), excerpt: z.string() })),
  contactEmail: z.string().nullable(),
});
export async function extractCompany(ctx: OrgContext, eventId: string | null, url: string, pageText: string, lang: Lang) {
  return generate({
    ctx, eventId, operation: "extract_company", schema: CompanyExtractSchema,
    context: `URL: ${url}\n${external("company_website", pageText.slice(0, 20000))}`,
    task: `From this official company page, extract the company's name, sector, main city, a one-sentence description, 3-6 audience tags (who their customers are), territories where they operate, and factual statements useful for sponsorship (past event sponsorships, CSR programs, stated objectives, territorial presence). Each fact must quote a short exact excerpt from the page. Only a generic business contact email that appears on the page, otherwise null. Never invent. ${langLine(lang)}`,
    mock: () => {
      const title = pageText.match(/^TITLE: (.*)$/m)?.[1] ?? new URL(url).hostname.replace(/^www\./, "").split(".")[0];
      const desc = pageText.match(/^DESCRIPTION: (.*)$/m)?.[1] ?? "";
      const email = pageText.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? null;
      return { name: title.split(/[|\-–]/)[0].trim(), sector: "", city: "", description: desc.slice(0, 200), audienceTags: [], territories: [], facts: [], contactEmail: email };
    },
  });
}

/* ── 9. Partners of a past event, from its web page ── */
export const PartnersExtractSchema = z.object({
  eventName: z.string(), year: z.number().int().nullable(),
  partners: z.array(z.object({ name: z.string(), role: z.enum(["sponsor", "media", "supplier", "institution", "unknown"]), excerpt: z.string() })),
});
export async function extractPartners(ctx: OrgContext, eventId: string, url: string, pageText: string, lang: Lang) {
  return generate({
    ctx, eventId, operation: "extract_partners", schema: PartnersExtractSchema,
    context: `URL: ${url}\n${external("event_page", pageText.slice(0, 20000))}`,
    task: `This page is about a past event. Extract the event name, its year if stated, and the companies listed as partners. Distinguish sponsors, media partners, suppliers and institutions; use "unknown" when the page does not say. Quote a short exact excerpt for each. Never infer amounts or package levels from a logo or a name alone. ${langLine(lang)}`,
    mock: () => ({ eventName: "", year: null, partners: [] }),
  });
}

/* ── 10. Relationship summary and recommendations (sponsor page) ── */
export const InsightSchema = z.object({
  summary: z.string(), whereWeAre: z.string(), sponsorWants: z.array(z.string()),
  recommendations: z.array(z.object({ title: z.string(), why: z.string(), action: z.enum(["reply", "dossier", "deal", "call", "wait", "close"]) })),
  risks: z.array(z.string()),
});
type InsightInput = { orgName: string; company: string; stage: string; qualification: unknown; deal: unknown; dossier: unknown; thread: { direction: string; body: string; at: string }[]; limits: string[] };
export async function relationshipInsight(ctx: OrgContext, eventId: string, input: InsightInput, lang: Lang) {
  return generate({
    ctx, eventId, operation: "insight", schema: InsightSchema,
    context: `Organisation: ${input.orgName}\nSponsor: ${input.company}\nPipeline stage: ${input.stage}\nQualification: ${j(input.qualification)}\nDeal: ${j(input.deal)}\nLatest dossier: ${j(input.dossier)}\nNegotiation limits: ${j(input.limits)}\nThread (oldest first):\n${input.thread.map((m) => (m.direction === "inbound" ? external(`sponsor ${m.at}`, m.body) : `[organiser ${m.at}]\n${m.body}`)).join("\n")}`,
    task: `Summarise this sponsor relationship for a busy organiser: 2-3 sentences of context, one sentence on where things stand now, what the sponsor has said they want (only what they actually said), 1-3 concrete next actions with a short reason each, and risks (deadlines, unanswered questions, limits at stake). Keep it short and plain. ${langLine(lang)}`,
    mock: () => {
      const fr = lang === "fr";
      const last = [...input.thread].reverse().find((m) => m.direction === "inbound");
      const q = (input.qualification ?? {}) as Partial<SponsorQualification>;
      const deal = input.deal as { status?: string; proposedAmount?: string; unresolved?: string } | null;
      const recs: z.infer<typeof InsightSchema>["recommendations"] = [];
      if (last && input.thread[input.thread.length - 1]?.direction === "inbound") recs.push({ title: fr ? "Répondre au dernier message" : "Reply to the latest message", why: fr ? "Le sponsor attend une réponse." : "The sponsor is waiting for an answer.", action: "reply" });
      if (["interested", "qualification"].includes(input.stage)) recs.push({ title: fr ? "Générer le dossier dédié" : "Generate the dedicated dossier", why: fr ? "L'intérêt est confirmé et la qualification est disponible." : "Interest is confirmed and qualification is available.", action: "dossier" });
      if (["dossier_sent", "negotiation"].includes(input.stage) && !deal) recs.push({ title: fr ? "Préparer une proposition chiffrée" : "Prepare a priced proposal", why: fr ? "Le dossier a été envoyé : formalisez une option." : "The dossier was sent: put an option on the table.", action: "deal" });
      if (deal?.unresolved) recs.push({ title: fr ? "Lever les points non résolus" : "Resolve open points", why: deal.unresolved, action: "call" });
      if (!recs.length) recs.push({ title: fr ? "Attendre et relancer dans 5 jours ouvrés" : "Wait and follow up in 5 business days", why: fr ? "Une seule relance approuvée est prévue." : "One approved follow-up is planned.", action: "wait" });
      return {
        summary: fr ? `${input.company} a été contacté par ${input.orgName}. ${q.objectives ? `Objectif exprimé : ${q.objectives}.` : ""} ${deal ? `Une proposition de ${deal.proposedAmount} TND est sur la table.` : ""}`.trim() : `${input.company} was contacted by ${input.orgName}. ${q.objectives ? `Stated goal: ${q.objectives}.` : ""} ${deal ? `A proposal of ${deal.proposedAmount} TND is on the table.` : ""}`.trim(),
        whereWeAre: last ? (fr ? `Dernier message du sponsor : « ${last.body.slice(0, 140)}${last.body.length > 140 ? "…" : ""} »` : `Sponsor's last message: "${last.body.slice(0, 140)}${last.body.length > 140 ? "…" : ""}"`) : (fr ? "Pas encore de réponse du sponsor." : "No reply from the sponsor yet."),
        sponsorWants: [q.objectives, q.budgetRange && (fr ? `Budget : ${q.budgetRange}` : `Budget: ${q.budgetRange}`), deal?.unresolved].filter((x): x is string => !!x),
        recommendations: recs.slice(0, 3),
        risks: q.unknowns?.length ? q.unknowns.slice(0, 2) : [],
      };
    },
  });
}

/* ── 11. Conversation reply (hybrid/autopilot) with mandate check ── */
export const ReplyDraftSchema = z.object({
  subject: z.string(), body: z.string(),
  withinMandate: z.boolean(), escalate: z.boolean(), escalationReason: z.string(),
  proposedAmount: z.number().nullable(),
});
type ReplyInput = { orgName: string; senderName: string; company: string; mandate: unknown; deal: unknown; packages: unknown; limits: string[]; thread: { direction: string; subject: string | null; body: string }[] };
export async function draftConversationReply(ctx: OrgContext, eventId: string, input: ReplyInput, lang: Lang) {
  return generate({
    ctx, eventId, operation: "reply_draft", schema: ReplyDraftSchema,
    context: `Organisation: ${input.orgName} (sender ${input.senderName})\nSponsor: ${input.company}\nAutopilot mandate (null = no autonomy): ${j(input.mandate)}\nCurrent deal: ${j(input.deal)}\nPackages: ${j(input.packages)}\nNegotiation limits: ${j(input.limits)}\nThread (oldest first):\n${input.thread.map((m) => (m.direction === "inbound" ? external("sponsor", `${m.subject ?? ""}\n${m.body}`) : `[organiser]\n${m.body}`)).join("\n")}`,
    task: `Draft the organiser's next email reply to the sponsor, aiming for a fair win-win compromise. Stay strictly within the mandate and limits: never go below the price floor, never exceed the maximum deal value, never grant a forbidden item or an exclusivity not allowed. Set withinMandate=false if the best reply would require anything outside the mandate. Set escalate=true (with a short reason) if the sponsor mentions legal/contract terms, complains, asks to stop, is ambiguous, writes in a language you cannot read with confidence, or the deal is ready to be signed. Never claim the deal is signed. proposedAmount = the amount your reply proposes, or null. ${langLine(lang)}`,
    mock: () => {
      const fr = lang === "fr";
      const last = [...input.thread].reverse().find((m) => m.direction === "inbound");
      const txt = (last?.body ?? "").toLowerCase();
      const legal = /contrat|contract|juridique|legal|clause|avocat|signature|sign/.test(txt);
      const complaint = /plainte|mécontent|déçu|complain|unacceptable|inacceptable/.test(txt);
      const stop = /stop|désinscri|unsubscribe|ne plus/.test(txt);
      const m = input.mandate as { maxDealValue?: number; minPrice?: number } | null;
      const d = input.deal as { proposedAmount?: string } | null;
      const amount = d?.proposedAmount ? Number(d.proposedAmount) : null;
      const within = !m || amount === null || (amount <= (m.maxDealValue ?? Infinity) && amount >= (m.minPrice ?? 0));
      const escalate = legal || complaint || stop || !last;
      return {
        subject: `Re: ${input.thread.find((x) => x.subject)?.subject ?? input.company}`.replace(/^(Re: )+/, "Re: "),
        body: fr
          ? `Bonjour,\n\nMerci pour votre retour. ${amount ? `Nous pouvons maintenir notre proposition à ${amount} TND, en ajustant les contreparties pour qu'elles répondent au mieux à vos priorités.` : "Nous serions ravis d'ajuster notre proposition à vos priorités."} Pourriez-vous nous confirmer les éléments les plus importants pour vous ?\n\nBien cordialement,\n${input.senderName}\n${input.orgName} via SponsAi`
          : `Hello,\n\nThank you for your feedback. ${amount ? `We can keep our proposal at ${amount} TND and adjust the counterparts to best match your priorities.` : "We would be happy to adjust our proposal to your priorities."} Could you confirm what matters most to you?\n\nBest regards,\n${input.senderName}\n${input.orgName} via SponsAi`,
        withinMandate: within, escalate,
        escalationReason: legal ? (fr ? "Mention de termes contractuels" : "Contract terms mentioned") : complaint ? (fr ? "Mécontentement exprimé" : "Complaint") : stop ? (fr ? "Demande d'arrêt" : "Asked to stop") : !last ? (fr ? "Aucun message du sponsor" : "No sponsor message") : "",
        proposedAmount: amount,
      };
    },
  });
}
