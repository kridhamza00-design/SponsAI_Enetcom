import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { EventForm } from "@/components/events/event-form";
import { updateEvent } from "@/app/actions/events";

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t } = await appContext();
  const ev = await getEvent(ctx, id);
  const action = async (f: FormData) => { "use server"; await updateEvent(id, f); const { redirect } = await import("next/navigation"); redirect(`/events/${id}`); };
  return <div className="mx-auto max-w-3xl"><EventForm action={action} initial={ev} submitLabel={t.common.save} /></div>;
}
