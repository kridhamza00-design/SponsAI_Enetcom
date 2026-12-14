"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Alert } from "@/components/ui/bits";

type Res = { error?: string; ok?: string } | void;
/** A form bound to a server action that may return { error }; the error shows under the fields. */
export function ResultForm({ action, children, className, encType }: { action: (form: FormData) => Promise<Res>; children: React.ReactNode; className?: string; encType?: string }) {
  const { t } = useT();
  const [state, run] = useActionState(async (_: Res, form: FormData) => action(form), undefined);
  return (
    <form action={run} className={className} encType={encType}>
      {children}
      {state?.error ? <div className="mt-3"><Alert tone="ember">{state.error.split(" · ").map((e) => tk(t, e)).join(" · ")}</Alert></div> : null}
    </form>
  );
}
