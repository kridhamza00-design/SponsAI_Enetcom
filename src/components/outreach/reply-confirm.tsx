"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Sparkles } from "lucide-react";
import { useT } from "@/i18n/client";
import { confirmReply } from "@/app/actions/outreach";

const CATS = ["interest", "dossier_request", "question", "redirect", "auto_reply", "refusal", "unsubscribe"] as const;
type Cat = (typeof CATS)[number];

/** The AI suggests a reading; a member confirms it. Only the confirmation moves the relationship. */
export function ReplyConfirm({ eventId, messageId, suggested, confidence, redirectTo }: { eventId: string; messageId: string; suggested: Cat | null; confidence: "low" | "medium" | "high" | null; redirectTo: string | null }) {
  const { t } = useT();
  const router = useRouter();
  const [cat, setCat] = useState<Cat>(suggested ?? "interest");
  const [redirect, setRedirect] = useState(redirectTo ?? "");
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 rounded-2xl border border-lilac/30 bg-lilac-soft/60 p-4">
      <p className="eyebrow mb-2">{t.prospect.category}{suggested && confidence ? ` · ${t.outreach.conf[confidence]}` : ""}</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t.prospect.category}>
        {CATS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={cat === c} onClick={() => setCat(c)}
            className={`chip ${cat === c ? "bg-ink text-paper" : "bg-paper text-ink-soft hover:bg-sand-deep"}`}>{t.prospect.cats[c]}{c === suggested ? <Sparkles className="size-3" aria-label={t.prospect.category} /> : null}</button>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink-soft">{t.prospect.catEffect[cat]}</p>
      {cat === "redirect" ? <input className="input mt-2" type="email" placeholder="nom@entreprise.tn" value={redirect} onChange={(e) => setRedirect(e.target.value)} aria-label={t.prospect.contactEmail} /> : null}
      <button type="button" className="btn btn-primary btn-sm mt-3" disabled={pending || (cat === "redirect" && !redirect)}
        onClick={() => start(async () => { await confirmReply(eventId, messageId, cat, redirect || undefined); router.refresh(); })}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{t.prospect.confirmCategory}
      </button>
    </div>
  );
}
