import { appContext } from "@/lib/context";
import { getOrg } from "@/lib/org";
import { Providers } from "@/components/providers";
import { DnaWizard } from "@/components/org/dna-wizard";
import { Logo } from "@/components/logo";
import { LocaleSwitch } from "@/components/locale-switch";

export const metadata = { title: "ADN de l'organisation" };
export default async function OnboardingPage() {
  const { ctx, t, locale } = await appContext();
  const org = await getOrg(ctx);
  return (
    <Providers>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="mb-10 flex items-center justify-between"><Logo /><LocaleSwitch locale={locale} /></div>
        <h1 className="h-display text-4xl sm:text-5xl">{t.dna.title}</h1>
        <p className="mt-3 mb-10 max-w-2xl text-muted">{t.dna.sub}</p>
        <DnaWizard orgName={org.name} dna={org.dna} summary={org.dnaSummary} status={org.dnaStatus} redirectTo="/dashboard" />
      </div>
    </Providers>
  );
}
