"use server";
import { and, eq } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { loadDashboard } from "@/lib/dashboard";
import { todoHref } from "@/lib/todo-href";

export type AssistantItem = { title: string; detail: string; href: string };
export type AssistantBrief = { name: string; items: AssistantItem[]; scope: "sponsor" | "event" | "all" };

const UUID = "[0-9a-f-]{36}";
const ACTION_HREF = { reply: "/conversation", dossier: "/dossier", deal: "/deal", call: "", wait: "", close: "" } as const;

/** Recommendations for the page the user is on: the sponsor's AI next steps, else the open tasks of the event or of all current events. */
export async function assistantBrief(pathname: string): Promise<AssistantBrief> {
  const { ctx, t, session } = await appContext();
  const name = session.name.split(" ")[0];
  const m = pathname.match(new RegExp(`^/events/(${UUID})(?:/(?:sponsors|prospection)/(${UUID}))?`, "i"));
  const eventId = m?.[1];
  const prospectId = m?.[2];
  const { data } = await loadDashboard(ctx, eventId ?? "current");
  const fromTodos = (todos: typeof data.todos) => todos.slice(0, 4).map((td) => ({
    title: td.label, detail: t.dash.todo.kinds[td.kind], href: todoHref(td),
  }));

  if (eventId && prospectId) {
    const [p] = await withOrg(ctx, (tx) => tx.select({ insight: s.prospects.insight }).from(s.prospects)
      .where(and(eq(s.prospects.id, prospectId), eq(s.prospects.eventId, eventId))));
    const base = `/events/${eventId}/sponsors/${prospectId}`;
    const recos = (p?.insight?.recommendations ?? []).slice(0, 3).map((r) => ({ title: r.title, detail: r.why, href: base + (ACTION_HREF[r.action] ?? "") }));
    const tasks = fromTodos(data.todos.filter((td) => td.prospectId === prospectId));
    const items = [...tasks, ...recos];
    if (!items.length && p) items.push({ title: t.sponsor.generateInsight, detail: t.sponsor.noInsight, href: base });
    return { name, items: items.slice(0, 4), scope: "sponsor" };
  }
  return { name, items: fromTodos(data.todos), scope: eventId ? "event" : "all" };
}
