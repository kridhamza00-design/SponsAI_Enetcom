"use client";
import { createContext, useContext } from "react";
import type { Dict, Locale } from ".";

const Ctx = createContext<{ t: Dict; locale: Locale } | null>(null);
export function I18nProvider({ t, locale, children }: { t: Dict; locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ t, locale }}>{children}</Ctx.Provider>;
}
export function useT() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useT outside I18nProvider");
  return v;
}
