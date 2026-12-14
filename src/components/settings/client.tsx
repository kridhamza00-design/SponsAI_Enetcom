"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { cx } from "@/lib/util";

export function CopyButton({ value }: { value: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* clipboard blocked: the link stays selectable */ }
    }}>
      {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span aria-live="polite">{done ? t.settings.team.copied : t.settings.team.copy}</span>
    </button>
  );
}

export function DigestToggle({ on, action }: { on: boolean; action: (on: boolean) => Promise<void> }) {
  const { t } = useT();
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [pending, start] = useTransition();
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
      <input type="checkbox" className="peer sr-only" checked={value} disabled={pending}
        onChange={(e) => { const v = e.target.checked; setValue(v); start(async () => { await action(v); router.refresh(); }); }} />
      <span aria-hidden className={cx("relative h-6 w-10 shrink-0 rounded-full transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ember peer-disabled:opacity-60", value ? "bg-ember" : "bg-sand-deep")}>
        <span className={cx("absolute top-1 left-1 size-4 rounded-full bg-white shadow transition", value && "translate-x-4")} />
      </span>
      {t.settings.digest.toggle}
      {pending ? <Loader2 className="size-4 animate-spin text-muted" aria-hidden /> : null}
    </label>
  );
}

/** Form bound to a server action that may return { error }. Shows the message inline and resets on success. */
export function ActionForm({ action, children, className }: { action: (f: FormData) => Promise<{ error?: string } | void>; children: React.ReactNode; className?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form className={className} action={async (f) => {
      setError(null);
      const r = await action(f);
      if (r && r.error) setError(tk(t, r.error)); else router.refresh();
    }}>
      {children}
      {error ? <p role="alert" className="mt-2 text-xs text-ember-deep">{error}</p> : null}
    </form>
  );
}
