import { getDict } from "@/i18n/server";
import { Logo } from "@/components/logo";
import { LocaleSwitch } from "@/components/locale-switch";
import Link from "next/link";
import { PASTELS, Shape } from "@/components/ui/shapes";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getDict();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col lg:justify-between">
        <Link href="/"><Logo dark /></Link>
        <div>
          <p className="h-display max-w-md text-5xl leading-[1.05]">{t.app.tagline}</p>
          <ol className="mt-10 grid max-w-lg grid-cols-3 gap-3 text-sm">
            {([[t.dna.title, "lemon", "plus"], [t.events.tabs.prospection, "rose", "drop"], [t.pipeline.columns.won, "olive", "burst"]] as const).map(([l, c, k]) => (
              <li key={l} className={`relative isolate min-h-28 overflow-hidden rounded-2xl p-4 font-medium text-ink ${PASTELS[c].bg}`}>
                <Shape kind={k} className={`-right-8 -bottom-8 size-20 ${PASTELS[c].shape}`} />{l}
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs text-paper/50">© SponsAi</p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between lg:justify-end"><span className="lg:hidden"><Logo /></span><LocaleSwitch /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
