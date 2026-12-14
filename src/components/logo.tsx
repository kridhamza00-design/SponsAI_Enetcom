export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden><rect width="64" height="64" rx="16" fill="#d4552a" /><path d="M32 13c3 8 12 12 12 23a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 8 5 8-3-6 0-13 1-19z" fill="#fbf8f2" /></svg>
      <span className={`h-display text-2xl ${dark ? "text-paper" : "text-ink"}`}>SponsAi</span>
    </span>
  );
}
