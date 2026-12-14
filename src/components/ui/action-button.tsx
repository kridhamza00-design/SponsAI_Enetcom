"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { cx } from "@/lib/util";

/** Runs a server action that returns { error?, ok? } and shows the translated outcome inline. */
export function ActionButton({ action, children, className = "btn btn-dark btn-sm", icon, okText }: {
  action: () => Promise<{ error?: string; ok?: string } | void>; children: React.ReactNode; className?: string; icon?: React.ReactNode; okText?: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={className} disabled={pending} aria-busy={pending}
        onClick={() => start(async () => {
          setMsg(null);
          const r = await action();
          if (r?.error) setMsg({ tone: "error", text: tk(t, r.error) });
          else if (r?.ok && okText) setMsg({ tone: "ok", text: tk(t, r.ok) });
          router.refresh();
        })}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}{children}
      </button>
      {msg ? <span role="status" className={cx("text-xs", msg.tone === "error" ? "text-ember-deep" : "text-sage")}>{msg.text}</span> : null}
    </span>
  );
}
