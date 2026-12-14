import { appContext } from "@/lib/context";
import { getOrg } from "@/lib/org";
import { EventForm } from "@/components/events/event-form";
import { createEvent } from "@/app/actions/events";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Nouvel événement" };
export default async function NewEventPage() {
  const { ctx, t } = await appContext();
  const org = await getOrg(ctx);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/events" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />{t.events.title}</Link>
      <h1 className="h-display mb-8 text-4xl">{t.events.new}</h1>
      <EventForm action={createEvent} submitLabel={t.events.create}
        initial={{ city: org.dna.city ?? "", excludedSectors: org.dna.excludedSectors ?? [], pastSponsors: org.dna.pastSponsorList ?? [] }} />
    </div>
  );
}
