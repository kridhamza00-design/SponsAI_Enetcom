"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, CalendarDays, HandCoins, Building2, Settings, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Logo } from "@/components/logo";
import { LocaleSwitch } from "@/components/locale-switch";
import { logout } from "@/app/actions/auth";
import { cx } from "@/lib/util";

type Ev = { id: string; name: string; status: string };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

export function Sidebar({ orgName, userName, events }: { orgName: string; userName: string; events: Ev[] }) {
  const { t, locale } = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const groups = [
    { label: t.nav.general, items: [
      { href: "/dashboard", label: t.nav.home, icon: LayoutDashboard },
      { href: "/events", label: t.nav.events, icon: CalendarDays },
      { href: "/deals", label: t.nav.deals, icon: HandCoins },
    ] },
    { label: t.nav.workspace, items: [
      { href: "/organization", label: t.nav.organization, icon: Building2 },
      { href: "/settings", label: t.nav.settings, icon: Settings },
    ] },
  ];
  const nav = (
    <nav className="flex h-full flex-col gap-7 p-5">
      <div className="flex items-center justify-between">
        <Link href="/dashboard" onClick={() => setOpen(false)}><Logo dark /></Link>
        <button className="text-paper/70 lg:hidden" onClick={() => setOpen(false)} aria-label={t.common.close}><X className="size-5" /></button>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-white/[.06] px-3 py-2.5">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-rose text-sm font-semibold text-ink">{initials(userName)}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-paper">{orgName}</span>
          <span className="block truncate text-xs text-paper/55">{userName}</span>
        </span>
      </div>
      {groups.map((g) => (
        <div key={g.label}>
          <p className="mb-2 px-3 text-xs text-paper/45">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ href, label, icon: Icon }) => {
              const active = path === href || (path.startsWith(href + "/") && !(href === "/events" && events.some((e) => path.startsWith(`/events/${e.id}`))));
              return (
                <li key={href}>
                  <Link href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                    className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", active ? "bg-white/[.08] font-medium text-rose" : "text-paper/75 hover:bg-white/[.05] hover:text-paper")}>
                    <Icon className="size-[18px]" aria-hidden /> {label}
                  </Link>
                  {href === "/events" && events.length > 0 ? (
                    <ul className="mt-1 ml-5 space-y-0.5 border-l border-white/10 pl-3">
                      {events.slice(0, 6).map((e) => {
                        const a = path.startsWith(`/events/${e.id}`);
                        return (
                          <li key={e.id}>
                            <Link href={`/events/${e.id}`} onClick={() => setOpen(false)} aria-current={a ? "page" : undefined}
                              className={cx("block truncate rounded-lg px-2 py-1.5 text-[13px] transition", a ? "bg-white/[.08] text-rose" : "text-paper/55 hover:text-paper")}>{e.name}</Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="mt-auto space-y-1">
        <LocaleSwitch locale={locale} label={t.nav.language} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-paper/75 hover:bg-white/[.05] hover:text-paper" />
        <form action={logout}>
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-paper/75 hover:bg-white/[.05] hover:text-paper"><LogOut className="size-[18px]" aria-hidden /> {t.nav.logout}</button>
        </form>
      </div>
    </nav>
  );
  return (
    <>
      <div className="no-print sticky top-0 z-30 flex items-center justify-between bg-sand/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} aria-label="Menu"><Menu className="size-4" /></button>
      </div>
      <aside className="no-print fixed inset-y-3 left-3 z-20 hidden w-64 overflow-y-auto rounded-[1.5rem] bg-ink lg:block">{nav}</aside>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-ink">{nav}</aside>
        </div>
      ) : null}
    </>
  );
}
