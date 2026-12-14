import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Sparkles, Target, Mail, KanbanSquare, FileText, HandCoins } from "lucide-react";
import { getSession } from "@/lib/session";
import { getDict } from "@/i18n/server";
import { Logo } from "@/components/logo";
import { LocaleSwitch } from "@/components/locale-switch";

export default async function Landing() {
  if (await getSession()) redirect("/dashboard");
  const { t, locale } = await getDict();
  const fr = locale === "fr";
  const steps = fr
    ? [[Sparkles, "ADN de l'organisation", "Décrivez-vous une fois, l'IA s'en souvient."], [Target, "Sponsors pertinents", "Six sources, chaque recommandation expliquée."], [Mail, "Handshake approuvé", "Un premier email court, envoyé depuis votre Gmail."], [FileText, "Dossier dédié", "Généré pour chaque sponsor intéressé."], [KanbanSquare, "Négociation", "Manuel, hybride ou pilote automatique encadré."], [HandCoins, "Revenus", "Proposé, signé et reçu, toujours distincts."]]
    : [[Sparkles, "Organisation DNA", "Describe yourself once; the AI remembers."], [Target, "Relevant sponsors", "Six sources, every recommendation explained."], [Mail, "Approved handshake", "A short first email, sent from your Gmail."], [FileText, "Dedicated dossier", "Generated for each interested sponsor."], [KanbanSquare, "Negotiation", "Manual, hybrid or bounded autopilot."], [HandCoins, "Revenue", "Proposed, signed and received, always separate."]];
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-2"><LocaleSwitch locale={locale} /><Link href="/login" className="btn btn-ghost btn-sm">{t.auth.login}</Link><Link href="/signup" className="btn btn-primary btn-sm">{t.auth.signup}<ArrowRight className="size-4" /></Link></div>
      </header>
      <section className="mx-auto max-w-4xl px-6 pt-16 pb-20 text-center">
        <p className="chip mx-auto bg-ember-soft text-ember-deep"><Sparkles className="size-3" /> Claude · Gmail · Docker</p>
        <h1 className="h-display mt-6 text-5xl sm:text-7xl">{fr ? "Décrivez votre événement." : "Describe your event."}<br /><span className="text-ember">{fr ? "SponsAi fait le reste." : "SponsAi does the rest."}</span></h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">{t.app.tagline} {fr ? "Du profil de l'organisation jusqu'au contrat signé et aux versements reçus." : "From your organisation profile to the signed contract and received payments."}</p>
        <div className="mt-8 flex justify-center gap-3"><Link href="/signup" className="btn btn-primary">{t.auth.signup}<ArrowRight className="size-4" /></Link><Link href="/login" className="btn btn-ghost">{t.auth.login}</Link></div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-24 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(([Icon, title, sub], i) => {
          const I = Icon as typeof Sparkles;
          return (
            <div key={i} className="card p-6">
              <div className="flex items-center justify-between"><I className="size-6 text-ember" /><span className="h-display text-3xl text-line">0{i + 1}</span></div>
              <h3 className="h-display mt-4 text-2xl">{title as string}</h3>
              <p className="mt-1 text-sm text-muted">{sub as string}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
