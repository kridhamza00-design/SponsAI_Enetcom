import { getDict } from "@/i18n/server";
import { Logo } from "@/components/logo";
import { LocaleSwitch } from "@/components/locale-switch";
import Link from "next/link";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getDict();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col lg:justify-between">
        <Link href="/"><Logo dark /></Link>
        <div>
          <p className="h-display max-w-md text-5xl leading-[1.05]">{t.app.tagline}</p>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-3 text-sm">
            {[["01", t.dna.title], ["02", t.events.tabs.prospection], ["03", t.pipeline.columns.won]].map(([n, l]) => (
              <div key={n} className="rounded-2xl bg-white/5 p-4"><div className="text-ember">{n}</div><div className="mt-2 text-paper/80">{l}</div></div>
            ))}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-ember/20 blur-3xl" />
        <p className="text-xs text-paper/50">© SponsAi</p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between lg:justify-end"><span className="lg:hidden"><Logo /></span><LocaleSwitch /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
