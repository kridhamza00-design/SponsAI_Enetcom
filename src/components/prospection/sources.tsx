"use client";
import { useState, useTransition } from "react";
import { History, Search, Globe, FileSpreadsheet, Link2, UserSearch, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Alert } from "@/components/ui/bits";
import { sourcePastEvents, sourceWebSearch, sourceWebsite, importCsv, addSocialCompany, type SourceResult } from "@/app/actions/prospection";
import { cx } from "@/lib/util";

type Key = "past_event" | "web_search" | "website" | "import" | "social" | "enrichment";
const ICONS: Record<Key, typeof Search> = { past_event: History, web_search: Search, website: Globe, import: FileSpreadsheet, social: Link2, enrichment: UserSearch };

export function SourcePanel({ eventId, demoSearch, defaultQuery }: { eventId: string; demoSearch: boolean; defaultQuery: string }) {
  const { t } = useT();
  const [open, setOpen] = useState<Key | null>(null);
  const [res, setRes] = useState<SourceResult | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<SourceResult>) => start(async () => { setRes(null); setRes(await fn()); });
  const keys: Key[] = ["past_event", "web_search", "website", "import", "social", "enrichment"];
  return (
    <section className="card p-6">
      <h2 className="h-display text-2xl">{t.prospection.findTitle}</h2>
      <p className="mb-4 text-sm text-muted">{t.prospection.findSub}</p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {keys.map((k) => {
          const Icon = ICONS[k];
          return (
            <button key={k} type="button" aria-expanded={open === k} onClick={() => { setOpen(open === k ? null : k); setRes(null); }}
              className={cx("flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition", open === k ? "border-ember bg-ember-soft/40" : "border-line bg-white hover:border-ink-soft")}>
              <Icon className={cx("size-5", open === k ? "text-ember" : "text-ink-soft")} />
              <span className="text-sm leading-tight font-semibold">{t.prospection.sources[k]}</span>
            </button>
          );
        })}
      </div>
      {open ? (
        <div className="mt-4 rounded-2xl bg-sand p-4">
          <p className="mb-3 text-sm text-ink-soft">{t.prospection.sourceSub[open]}</p>
          {open === "past_event" ? (
            <button className="btn btn-dark" disabled={pending} onClick={() => run(() => sourcePastEvents(eventId))}>{pending ? <Loader2 className="size-4 animate-spin" /> : <History className="size-4" />}{t.prospection.run}</button>
          ) : open === "web_search" ? (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q") as string; run(() => sourceWebSearch(eventId, q)); }}>
              <input className="input flex-1" name="q" defaultValue={defaultQuery} placeholder={t.prospection.searchPlaceholder} aria-label={t.common.search} />
              <button className="btn btn-dark" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}{t.prospection.run}</button>
            </form>
          ) : open === "website" ? (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const u = new FormData(e.currentTarget).get("url") as string; run(() => sourceWebsite(eventId, u)); }}>
              <input className="input flex-1" name="url" type="url" required placeholder={t.prospection.urlPlaceholder} aria-label="URL" />
              <button className="btn btn-dark" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Globe className="size-4" />}{t.prospection.run}</button>
            </form>
          ) : open === "import" ? (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => importCsv(eventId, f)); }}>
              <input className="input flex-1" type="file" name="file" accept=".csv,text/csv" required aria-label="CSV" />
              <button className="btn btn-dark" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}{t.prospection.run}</button>
            </form>
          ) : open === "social" ? (
            <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => addSocialCompany(eventId, f)); }}>
              <input className="input" name="name" required placeholder={t.prospect.company} aria-label={t.prospect.company} />
              <input className="input" name="url" type="url" required placeholder="https://www.linkedin.com/company/…" aria-label="URL" />
              <input className="input" name="sector" placeholder={t.sponsors.sector} aria-label={t.sponsors.sector} />
              <input className="input" name="city" placeholder={t.sponsors.city} aria-label={t.sponsors.city} />
              <button className="btn btn-dark sm:col-span-2" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}{t.common.add}</button>
            </form>
          ) : (
            <p className="text-sm text-muted">↓ {t.prospection.outreachTitle} → {t.prospection.findContact}</p>
          )}
          {demoSearch && (open === "past_event" || open === "web_search") ? <p className="mt-2 text-xs text-muted">{t.prospection.demoSource}</p> : null}
          {res ? <div className="mt-3"><Alert tone={res.error ? "ember" : "sage"}>{res.error ? tk(t, res.error) : `${res.count ?? 0} ${t.prospection.found}`}</Alert></div> : null}
        </div>
      ) : null}
    </section>
  );
}
