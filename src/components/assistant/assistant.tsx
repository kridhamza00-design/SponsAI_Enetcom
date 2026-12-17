"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowUpRight, Loader2, Sparkles, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { assistantBrief, type AssistantBrief } from "@/app/actions/assistant";
import { cx } from "@/lib/util";

/** Floating assistant: reads the current page and lists what to do next. */
export function Assistant() {
  const { t } = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState<{ path: string; data: AssistantBrief } | null>(null);
  const [failed, setFailed] = useState(false);
  const [showList, setShowList] = useState(false);
  const [pending, start] = useTransition();
  const panel = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => start(async () => {
    setFailed(false);
    try { setBrief({ path, data: await assistantBrief(path) }); } catch { setFailed(true); }
  }), [path]);

  const close = useCallback(() => { setOpen(false); setShowList(false); launcher.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const toggle = () => {
    if (open) return close();
    setOpen(true);
    if (!brief || brief.path !== path) { setShowList(false); load(); }
  };

  const data = brief?.path === path ? brief.data : null;
  const n = data?.items.length ?? 0;
  const count = n === 0 ? t.assistant.count.zero : n === 1 ? t.assistant.count.one : t.assistant.count.many.replace("{n}", String(n));

  return (
    <div className="no-print fixed right-4 bottom-4 z-30 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open ? (
        <div ref={panel} tabIndex={-1} role="dialog" aria-modal="false" aria-label={t.assistant.title}
          className="assistant-in w-[min(22rem,calc(100vw-2rem))] rounded-[1.75rem] bg-ink p-5 text-paper shadow-[0_18px_40px_-12px_rgb(27_24_19/0.45)] outline-none">
          <div className="flex items-center justify-between gap-3">
            <p className="h-display text-lg">{t.assistant.title}</p>
            <button type="button" onClick={close} aria-label={t.assistant.close} className="grid size-8 place-items-center rounded-full bg-rose text-ink transition hover:bg-rose-deep"><X className="size-4" /></button>
          </div>

          <div className="mt-4 flex items-end gap-2.5" aria-live="polite">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-rose text-ink"><Sparkles className="size-4" /></span>
            <div className="min-w-0 flex-1 space-y-1.5 text-sm">
              {pending && !data ? (
                <p className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-ink"><Loader2 className="size-4 animate-spin" aria-hidden />{t.assistant.loading}</p>
              ) : failed ? (
                <p className="rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-ink">{t.assistant.error}</p>
              ) : data ? (
                <>
                  <p className="w-fit rounded-2xl bg-paper px-3 py-2 text-ink">{t.assistant.hello.replace("{name}", data.name)}</p>
                  <p className="w-fit rounded-2xl bg-paper px-3 py-2 text-ink">{t.assistant.intro[data.scope]}</p>
                  <p className="w-fit rounded-2xl rounded-bl-md bg-paper px-3 py-2 text-ink">{count}</p>
                </>
              ) : null}
            </div>
          </div>

          {failed ? (
            <button type="button" onClick={load} className="btn mt-4 w-full bg-rose text-ink hover:bg-rose-deep">{t.assistant.retry}</button>
          ) : data && n > 0 ? (
            <>
              <button type="button" onClick={() => setShowList((v) => !v)} aria-expanded={showList}
                className="btn mt-4 w-full bg-rose text-ink hover:bg-rose-deep">{showList ? t.assistant.hide : t.assistant.show}</button>
              {showList ? (
                <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                  {data.items.map((it, i) => (
                    <li key={i}>
                      <Link href={it.href} onClick={close} className="group flex items-start gap-3 rounded-2xl bg-white/[.07] p-3 transition hover:bg-white/[.12]">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{it.title}</span>
                          <span className="mt-0.5 block text-xs text-paper/70">{it.detail}</span>
                        </span>
                        <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-rose transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      <button ref={launcher} type="button" onClick={toggle} aria-expanded={open}
        className={cx("inline-flex items-center gap-2 rounded-full p-2.5 text-sm sm:pr-4 font-semibold shadow-[0_10px_24px_-10px_rgb(27_24_19/0.5)] transition",
          open ? "bg-paper text-ink ring-1 ring-ink" : "bg-ink text-paper hover:bg-ink-soft")}>
        <span aria-hidden className="grid size-7 place-items-center rounded-full bg-rose text-ink"><Sparkles className="size-4" /></span>
        <span className="sr-only sm:not-sr-only">{t.assistant.open}</span>
      </button>
    </div>
  );
}
