import type { DashTodo } from "@/domain/dashboard";

/** Where a dashboard task takes the user. */
export function todoHref(td: DashTodo) {
  if (!td.prospectId) return `/events/${td.eventId}`;
  if (!td.sponsor) return `/events/${td.eventId}/prospection/${td.prospectId}`;
  return td.kind === "reply" || td.kind === "draft" ? `/events/${td.eventId}/sponsors/${td.prospectId}/conversation` : `/events/${td.eventId}/sponsors/${td.prospectId}`;
}
