import { appContext } from "@/lib/context";
import { getOrg } from "@/lib/org";
import { DnaWizard } from "@/components/org/dna-wizard";
import { Chip } from "@/components/ui/bits";

export const metadata = { title: "Organisation" };
export default async function OrganizationPage() {
  const { ctx, t } = await appContext();
  const org = await getOrg(ctx);
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="h-display text-4xl">{t.dna.title}</h1>
        <Chip tone={org.dnaStatus === "confirmed" ? "sage" : "butter"}>{org.dnaStatus === "confirmed" ? t.dna.confirmed : t.dna.draftState}</Chip>
      </div>
      <DnaWizard orgName={org.name} dna={org.dna} summary={org.dnaSummary} status={org.dnaStatus} redirectTo="/organization" startStep={org.dnaSummary ? 5 : 0} />
    </div>
  );
}
