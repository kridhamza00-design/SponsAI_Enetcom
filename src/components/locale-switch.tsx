"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { setLocale } from "@/app/actions/auth";

export function LocaleSwitch({ locale, label, className = "btn btn-ghost btn-sm" }: { locale?: "fr" | "en"; label?: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const current = locale ?? (typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "fr");
  const next = current === "fr" ? "en" : "fr";
  return (
    <button type="button" className={className} disabled={pending} onClick={() => start(async () => { await setLocale(next); router.refresh(); })}>
      <Languages className="size-4" aria-hidden /> {label ?? (next === "en" ? "English" : "Français")}
    </button>
  );
}
