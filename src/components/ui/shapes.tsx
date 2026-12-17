import { cx } from "@/lib/util";

/** Large flat shapes that sit behind the content of a pastel card, half cut off by its edge. */
const PATHS = {
  plus: "M38 0H62A6 6 0 0 1 68 6V26A6 6 0 0 0 74 32H94A6 6 0 0 1 100 38V62A6 6 0 0 1 94 68H74A6 6 0 0 0 68 74V94A6 6 0 0 1 62 100H38A6 6 0 0 1 32 94V74A6 6 0 0 0 26 68H6A6 6 0 0 1 0 62V38A6 6 0 0 1 6 32H26A6 6 0 0 0 32 26V6A6 6 0 0 1 38 0Z",
  burst: "M50.0 0.0L58.5 21.2L77.0 7.9L72.7 30.4L95.5 29.2L79.7 45.7L99.5 57.1L77.3 62.5L87.8 82.7L66.2 75.2L64.1 98.0L50.0 80.0L35.9 98.0L33.8 75.2L12.2 82.7L22.7 62.5L0.5 57.1L20.3 45.7L4.5 29.2L27.3 30.4L23.0 7.9L41.5 21.2z",
  drop: "M50 2C78 2 98 24 98 50S78 98 50 98 2 78 2 50C2 30 14 2 50 2z",
  tri: "M14 6h72a8 8 0 0 1 6.9 12l-36 62a8 8 0 0 1-13.8 0l-36-62A8 8 0 0 1 14 6z",
  arch: "M2 98V50a48 48 0 0 1 96 0v48z",
} as const;
export type ShapeKind = keyof typeof PATHS;

export function Shape({ kind, className }: { kind: ShapeKind; className?: string }) {
  return (
    <svg viewBox="-4 -4 108 108" aria-hidden className={cx("pointer-events-none absolute -z-10", className)}>
      <path d={PATHS[kind]} fill="currentColor" />
    </svg>
  );
}

/** Pastel card faces, each with its shape color. Text on all of them stays ink. */
export const PASTELS = {
  lemon: { bg: "bg-lemon", shape: "text-lemon-deep", soft: "bg-lemon/45" },
  rose: { bg: "bg-rose", shape: "text-rose-deep", soft: "bg-rose/45" },
  olive: { bg: "bg-olive", shape: "text-olive-deep", soft: "bg-olive/45" },
  sky: { bg: "bg-sky-pastel", shape: "text-sky-deep", soft: "bg-sky-pastel/50" },
  lilac: { bg: "bg-lilac-pastel", shape: "text-lilac-deep", soft: "bg-lilac-pastel/50" },
} as const;
export type Pastel = keyof typeof PASTELS;
