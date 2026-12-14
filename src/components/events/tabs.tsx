"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/util";

export function EventTabs({ base, tabs }: { base: string; tabs: { href: string; label: string; count?: number }[] }) {
  const path = usePathname();
  return (
    <nav className="no-print -mb-px flex gap-1 overflow-x-auto" aria-label="Sections">
      {tabs.map((tab) => {
        const href = base + tab.href;
        const active = tab.href === "" ? path === base || path === base + "/edit" : path.startsWith(href);
        return (
          <Link key={tab.href} href={href} aria-current={active ? "page" : undefined}
            className={cx("flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition", active ? "border-ember text-ink" : "border-transparent text-muted hover:text-ink")}>
            {tab.label}
            {tab.count !== undefined ? <span className={cx("rounded-full px-2 py-0.5 text-[11px]", active ? "bg-ember text-white" : "bg-sand-deep text-ink-soft")}>{tab.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
