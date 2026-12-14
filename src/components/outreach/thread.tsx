import { Bot, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import type { Dict } from "@/i18n";
import { formatDate, cx } from "@/lib/util";
import { schema as s } from "@/db";

type Msg = typeof s.messages.$inferSelect;
/** Read-only timeline of sent and received emails, oldest first. Drafts are excluded. */
export function Thread({ messages, t, locale, companyName, children }: { messages: Msg[]; t: Dict; locale: string; companyName: string; children?: (m: Msg) => React.ReactNode }) {
  const shown = messages.filter((m) => m.direction === "inbound" || m.status === "sent" || m.status === "uncertain" || m.status === "failed");
  if (!shown.length) return <p className="text-sm text-muted">{t.prospect.noMessages}</p>;
  return (
    <ol className="space-y-4">
      {shown.map((m) => {
        const inbound = m.direction === "inbound";
        const when = m.sentAt ?? m.createdAt;
        return (
          <li key={m.id} className={cx("flex", inbound ? "justify-start" : "justify-end")}>
            <div className={cx("w-full max-w-[44rem] rounded-3xl p-4", inbound ? "rounded-tl-md bg-paper ring-1 ring-line" : "rounded-tr-md bg-ink text-paper")}>
              <div className={cx("mb-1 flex flex-wrap items-center gap-2 text-xs", inbound ? "text-muted" : "text-paper/60")}>
                {inbound ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
                <span className="font-semibold">{inbound ? (m.fromEmail ?? companyName) : (m.toEmail ?? "")}</span>
                <span>· {formatDate(when, locale)}</span>
                {m.sentByAi ? <span className="chip bg-lilac-soft text-lilac"><Bot className="size-3" />{t.modes.sentByAi}</span> : null}
                {m.status === "failed" || m.status === "uncertain" ? <span className="chip bg-blush-soft text-blush">{t.outreach.status[m.status]}</span> : null}
              </div>
              {m.subject ? <p className="font-semibold [overflow-wrap:anywhere]">{m.subject}</p> : null}
              <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
              {children?.(m)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
