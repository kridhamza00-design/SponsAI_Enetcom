"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cx } from "@/lib/util";

export function Submit({ children, pendingLabel, className = "btn btn-primary", name, value, disabled }: {
  children: React.ReactNode; pendingLabel?: string; className?: string; name?: string; value?: string; disabled?: boolean;
}) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button type="submit" className={cx(className)} disabled={pending || disabled} name={name} value={value} aria-busy={mine}>
      {mine ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {mine && pendingLabel ? pendingLabel : children}
    </button>
  );
}
